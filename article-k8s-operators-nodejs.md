# Building Kubernetes Operators with Node.js: Automate Your Infrastructure

Kubernetes operators are the automation layer that transforms your cluster from a static deployment platform into a self-healing, self-scaling system. While Go dominates operator development — largely because the official Operator SDK is built on it — Node.js is a fully capable alternative, especially for teams with JavaScript expertise who need to automate infrastructure without hiring a Go developer.

This guide builds a real operator from scratch: a **DatabaseConnectionScaler** that watches your pods and automatically adjusts the maximum connection pool size on a PostgreSQL connection manager (PgBouncer). We'll cover every layer — Custom Resource Definitions, controllers, reconciliation loops, informers, leader election, error handling, and local testing with `kind`.

By the end you'll have a production-ready operator skeleton you can adapt to any automation scenario.

---

## Prerequisites

- Node.js 18+
- `kubectl` configured against a cluster (or `kind`/`minikube` locally)
- Basic familiarity with Kubernetes objects (Pods, Deployments, ConfigMaps)

Install the Kubernetes client for Node.js:

```bash
npm install @kubernetes/client-node
npm install --save-dev @types/node typescript ts-node
```

---

## What Is a Kubernetes Operator?

An operator is a pattern, not a product. It combines:

1. A **Custom Resource Definition (CRD)** — teaches Kubernetes about a new object type you invented.
2. A **controller** — a loop that watches your objects and reconciles actual cluster state toward the desired state you declared.
3. **Domain knowledge** encoded into reconciliation logic (the "operator" part — it knows _how_ to run your software).

The canonical reconciliation loop pseudocode:

```
while true:
  desired = read_custom_resource()
  actual  = observe_cluster_state()
  if desired != actual:
    act_to_close_the_gap()
  sleep_or_wait_for_event()
```

Node.js implements this with `@kubernetes/client-node`'s `Watch` and `Informer` APIs.

---

## Step 1: Define the Custom Resource Definition

Our CRD describes a `DatabaseConnectionScaler` object. Create `crd.yaml`:

```yaml
apiVersion: apiextensions.k8s.io/v1
kind: CustomResourceDefinition
metadata:
  name: databaseconnectionscalers.ops.example.com
spec:
  group: ops.example.com
  versions:
    - name: v1alpha1
      served: true
      storage: true
      schema:
        openAPIV3Schema:
          type: object
          properties:
            spec:
              type: object
              required: [targetDeployment, pgbouncerConfigMap, minConnections, maxConnections]
              properties:
                targetDeployment:
                  type: string
                  description: "Deployment whose replica count drives connection scaling"
                pgbouncerConfigMap:
                  type: string
                  description: "ConfigMap holding pgbouncer.ini"
                minConnections:
                  type: integer
                  minimum: 1
                maxConnections:
                  type: integer
                  minimum: 1
                connectionsPerPod:
                  type: integer
                  default: 5
                  description: "Extra connections to allocate per pod replica"
            status:
              type: object
              properties:
                currentMaxConnections:
                  type: integer
                lastScaleTime:
                  type: string
                conditions:
                  type: array
                  items:
                    type: object
                    properties:
                      type:
                        type: string
                      status:
                        type: string
                      message:
                        type: string
                      lastTransitionTime:
                        type: string
  scope: Namespaced
  names:
    plural: databaseconnectionscalers
    singular: databaseconnectionscaler
    kind: DatabaseConnectionScaler
    shortNames: [dcs]
```

Apply it:

```bash
kubectl apply -f crd.yaml
```

Once applied, Kubernetes treats `DatabaseConnectionScaler` as a first-class object you can `kubectl get`, `kubectl describe`, and RBAC-protect.

---

## Step 2: Project Structure

```
k8s-db-operator/
├── src/
│   ├── operator.ts          # entry point
│   ├── controller.ts        # reconciliation logic
│   ├── informer.ts          # event watching
│   ├── leaderElection.ts    # HA leader election
│   └── types.ts             # TypeScript interfaces
├── manifests/
│   ├── crd.yaml
│   ├── rbac.yaml
│   └── deployment.yaml
├── test/
│   └── controller.test.ts
├── tsconfig.json
└── package.json
```

---

## Step 3: TypeScript Interfaces

```typescript
// src/types.ts
export interface DatabaseConnectionScalerSpec {
  targetDeployment: string;
  pgbouncerConfigMap: string;
  minConnections: number;
  maxConnections: number;
  connectionsPerPod: number;
}

export interface ScalerCondition {
  type: 'Ready' | 'Scaling' | 'Error';
  status: 'True' | 'False' | 'Unknown';
  message: string;
  lastTransitionTime: string;
}

export interface DatabaseConnectionScalerStatus {
  currentMaxConnections?: number;
  lastScaleTime?: string;
  conditions?: ScalerCondition[];
}

export interface DatabaseConnectionScaler {
  apiVersion: string;
  kind: 'DatabaseConnectionScaler';
  metadata: {
    name: string;
    namespace: string;
    resourceVersion?: string;
    uid?: string;
  };
  spec: DatabaseConnectionScalerSpec;
  status?: DatabaseConnectionScalerStatus;
}
```

---

## Step 4: The Informer — Watching for Events

Kubernetes informers are the efficient way to watch resources. Unlike a raw `Watch` that reconnects on every call, an informer maintains a local cache and reconnects automatically on failure.

```typescript
// src/informer.ts
import * as k8s from '@kubernetes/client-node';
import { DatabaseConnectionScaler } from './types';

export type ResourceEventHandler = {
  onAdd:    (obj: DatabaseConnectionScaler) => void;
  onModify: (obj: DatabaseConnectionScaler) => void;
  onDelete: (obj: DatabaseConnectionScaler) => void;
};

export function createScalerInformer(
  kc: k8s.KubeConfig,
  namespace: string,
  handlers: ResourceEventHandler
): k8s.Informer<DatabaseConnectionScaler> {
  const customApi = kc.makeApiClient(k8s.CustomObjectsApi);

  const listFn = () =>
    customApi.listNamespacedCustomObject(
      'ops.example.com',
      'v1alpha1',
      namespace,
      'databaseconnectionscalers'
    ) as Promise<{ response: any; body: k8s.KubernetesListObject<DatabaseConnectionScaler> }>;

  const informer = k8s.makeInformer<DatabaseConnectionScaler>(
    kc,
    `/apis/ops.example.com/v1alpha1/namespaces/${namespace}/databaseconnectionscalers`,
    listFn
  );

  informer.on('add',    (obj) => handlers.onAdd(obj));
  informer.on('update', (obj) => handlers.onModify(obj));
  informer.on('delete', (obj) => handlers.onDelete(obj));

  informer.on('error', (err) => {
    console.error('[Informer] error:', err.message);
    // Informer auto-restarts; we just log here
  });

  return informer;
}
```

The informer emits `add`, `update`, and `delete` events. All three funnel into the same reconciliation function — the controller doesn't care _why_ state changed, only _what_ the desired state is now.

---

## Step 5: The Controller — Reconciliation Loop

This is the heart of the operator. The `reconcile` function is idempotent: called once or a hundred times with the same desired state, it produces the same result.

```typescript
// src/controller.ts
import * as k8s from '@kubernetes/client-node';
import { DatabaseConnectionScaler, ScalerCondition } from './types';

const GROUP   = 'ops.example.com';
const VERSION = 'v1alpha1';
const PLURAL  = 'databaseconnectionscalers';

export class DatabaseConnectionController {
  private appsApi:   k8s.AppsV1Api;
  private coreApi:   k8s.CoreV1Api;
  private customApi: k8s.CustomObjectsApi;

  // Simple exponential backoff tracker per resource UID
  private backoffMap = new Map<string, { attempts: number; nextRetry: number }>();

  constructor(private kc: k8s.KubeConfig) {
    this.appsApi   = kc.makeApiClient(k8s.AppsV1Api);
    this.coreApi   = kc.makeApiClient(k8s.CoreV1Api);
    this.customApi = kc.makeApiClient(k8s.CustomObjectsApi);
  }

  async reconcile(resource: DatabaseConnectionScaler): Promise<void> {
    const { name, namespace, uid } = resource.metadata;
    const key = `${namespace}/${name}`;
    console.log(`[Controller] Reconciling ${key}`);

    // Check backoff
    const backoff = this.backoffMap.get(uid ?? key);
    if (backoff && Date.now() < backoff.nextRetry) {
      console.log(`[Controller] ${key} in backoff, skipping`);
      return;
    }

    try {
      await this._reconcileInner(resource);
      // Success — clear backoff
      this.backoffMap.delete(uid ?? key);
    } catch (err: any) {
      await this._handleReconcileError(resource, err);
    }
  }

  private async _reconcileInner(resource: DatabaseConnectionScaler): Promise<void> {
    const { name, namespace } = resource.metadata;
    const { targetDeployment, pgbouncerConfigMap, minConnections, maxConnections, connectionsPerPod } = resource.spec;

    // 1. Get current replica count of the target Deployment
    const deploymentResp = await this.appsApi.readNamespacedDeployment(targetDeployment, namespace);
    const replicas = deploymentResp.body.status?.readyReplicas ?? 0;

    // 2. Calculate desired max_connections
    const desired = Math.min(
      Math.max(minConnections, replicas * connectionsPerPod),
      maxConnections
    );

    // 3. Read current PgBouncer ConfigMap
    const cmResp = await this.coreApi.readNamespacedConfigMap(pgbouncerConfigMap, namespace);
    const currentIni = cmResp.body.data?.['pgbouncer.ini'] ?? '';
    const currentMaxMatch = currentIni.match(/max_client_conn\s*=\s*(\d+)/);
    const current = currentMaxMatch ? parseInt(currentMaxMatch[1], 10) : -1;

    if (current === desired) {
      console.log(`[Controller] ${name}: max_client_conn already at ${desired}, no-op`);
      await this._updateStatus(resource, desired, 'Ready', 'True', 'Connection pool is correctly sized');
      return;
    }

    console.log(`[Controller] ${name}: scaling max_client_conn ${current} → ${desired} (${replicas} ready pods)`);

    // 4. Patch the ConfigMap
    const newIni = currentIni.replace(
      /max_client_conn\s*=\s*\d+/,
      `max_client_conn = ${desired}`
    );

    if (!newIni.includes('max_client_conn')) {
      throw new Error(`pgbouncer.ini in ConfigMap '${pgbouncerConfigMap}' has no max_client_conn field`);
    }

    await this.coreApi.patchNamespacedConfigMap(
      pgbouncerConfigMap,
      namespace,
      { data: { 'pgbouncer.ini': newIni } },
      undefined, undefined, undefined, undefined,
      { headers: { 'Content-Type': 'application/strategic-merge-patch+json' } }
    );

    // 5. Update status subresource
    await this._updateStatus(resource, desired, 'Scaling', 'True',
      `Scaled from ${current} to ${desired} connections for ${replicas} ready pods`);
  }

  private async _updateStatus(
    resource: DatabaseConnectionScaler,
    maxConns: number,
    condType: ScalerCondition['type'],
    condStatus: ScalerCondition['status'],
    message: string
  ): Promise<void> {
    const { name, namespace } = resource.metadata;

    const statusPatch = {
      status: {
        currentMaxConnections: maxConns,
        lastScaleTime: new Date().toISOString(),
        conditions: [{
          type: condType,
          status: condStatus,
          message,
          lastTransitionTime: new Date().toISOString()
        }]
      }
    };

    try {
      await this.customApi.patchNamespacedCustomObjectStatus(
        GROUP, VERSION, namespace, PLURAL, name,
        statusPatch,
        undefined, undefined, undefined,
        { headers: { 'Content-Type': 'application/merge-patch+json' } }
      );
    } catch (err: any) {
      // Status updates failing is non-fatal — log and continue
      console.warn(`[Controller] Failed to update status for ${name}:`, err.message);
    }
  }

  private async _handleReconcileError(
    resource: DatabaseConnectionScaler,
    err: Error
  ): Promise<void> {
    const { name, namespace, uid } = resource.metadata;
    const key = uid ?? `${namespace}/${name}`;

    const existing = this.backoffMap.get(key) ?? { attempts: 0, nextRetry: 0 };
    const attempts = existing.attempts + 1;

    // Exponential backoff: 1s, 2s, 4s, 8s … capped at 5 minutes
    const delayMs = Math.min(1000 * Math.pow(2, attempts - 1), 300_000);
    this.backoffMap.set(key, { attempts, nextRetry: Date.now() + delayMs });

    console.error(
      `[Controller] Reconcile error for ${namespace}/${name} ` +
      `(attempt ${attempts}, retry in ${delayMs / 1000}s):`,
      err.message
    );

    await this._updateStatus(resource, 0, 'Error', 'True', err.message);
  }
}
```

Key design decisions here:

- **Idempotency**: comparing desired vs. actual before patching avoids thundering-herd updates.
- **Status subresource**: updated separately so controllers don't clobber each other's writes.
- **Backoff map**: keyed by UID, not name, so renames don't reset the counter.

---

## Step 6: Leader Election for High Availability

Running multiple operator replicas without coordination causes split-brain. Kubernetes solves this with a Lease object — only the pod holding the lease acts as leader; others stand by.

```typescript
// src/leaderElection.ts
import * as k8s from '@kubernetes/client-node';
import * as os from 'os';

export interface LeaderElectionConfig {
  namespace: string;
  leaseName: string;
  leaseDurationSeconds?: number;
  renewDeadlineSeconds?: number;
  retryPeriodMs?: number;
}

export class LeaderElector {
  private readonly identity: string;
  private readonly coordinationApi: k8s.CoordinationV1Api;
  private isLeader = false;
  private renewInterval?: NodeJS.Timeout;

  constructor(
    private kc: k8s.KubeConfig,
    private config: LeaderElectionConfig
  ) {
    this.identity        = `${os.hostname()}-${process.pid}`;
    this.coordinationApi = kc.makeApiClient(k8s.CoordinationV1Api);
  }

  async run(onBecomeLeader: () => void, onLoseLeader: () => void): Promise<void> {
    const { namespace, leaseName } = this.config;
    const leaseDuration = this.config.leaseDurationSeconds ?? 15;
    const renewDeadline = this.config.renewDeadlineSeconds ?? 10;
    const retryPeriod   = this.config.retryPeriodMs ?? 2000;

    console.log(`[LeaderElection] Identity: ${this.identity}`);

    const tryAcquire = async () => {
      try {
        const now = new Date().toISOString();
        const expiry = new Date(Date.now() + leaseDuration * 1000).toISOString();

        let lease: k8s.V1Lease;
        try {
          const resp = await this.coordinationApi.readNamespacedLease(leaseName, namespace);
          lease = resp.body;
        } catch (e: any) {
          if (e.response?.statusCode === 404) {
            // Create the lease
            const created = await this.coordinationApi.createNamespacedLease(namespace, {
              metadata: { name: leaseName, namespace },
              spec: {
                holderIdentity: this.identity,
                leaseDurationSeconds: leaseDuration,
                acquireTime: new k8s.V1MicroTime(now),
                renewTime:   new k8s.V1MicroTime(now),
              }
            });
            lease = created.body;
          } else {
            throw e;
          }
        }

        const holder  = lease.spec?.holderIdentity;
        const renew   = lease.spec?.renewTime ? new Date(lease.spec.renewTime as any).getTime() : 0;
        const expired = Date.now() > renew + leaseDuration * 1000;

        if (holder === this.identity || expired) {
          // We can take/keep the lease
          await this.coordinationApi.patchNamespacedLease(
            leaseName, namespace,
            {
              spec: {
                holderIdentity: this.identity,
                leaseDurationSeconds: leaseDuration,
                acquireTime: expired ? new k8s.V1MicroTime(now) : lease.spec?.acquireTime,
                renewTime:   new k8s.V1MicroTime(now),
                leaseTransitions: (lease.spec?.leaseTransitions ?? 0) + (expired ? 1 : 0),
              }
            },
            undefined, undefined, undefined, undefined,
            { headers: { 'Content-Type': 'application/strategic-merge-patch+json' } }
          );

          if (!this.isLeader) {
            this.isLeader = true;
            console.log('[LeaderElection] Became leader');
            onBecomeLeader();
            this.startRenewing(leaseName, namespace, renewDeadline, onLoseLeader);
          }
        } else {
          if (this.isLeader) {
            this.isLeader = false;
            console.log('[LeaderElection] Lost leadership');
            onLoseLeader();
          }
        }
      } catch (err: any) {
        console.error('[LeaderElection] Error:', err.message);
      }
    };

    // Attempt on startup and then every retryPeriod
    await tryAcquire();
    setInterval(tryAcquire, retryPeriod);
  }

  private startRenewing(
    leaseName: string,
    namespace: string,
    renewDeadline: number,
    onLoseLeader: () => void
  ): void {
    const intervalMs = (renewDeadline * 1000) / 2;
    this.renewInterval = setInterval(async () => {
      try {
        await this.coordinationApi.patchNamespacedLease(
          leaseName, namespace,
          { spec: { holderIdentity: this.identity, renewTime: new k8s.V1MicroTime(new Date().toISOString()) } },
          undefined, undefined, undefined, undefined,
          { headers: { 'Content-Type': 'application/strategic-merge-patch+json' } }
        );
      } catch (err: any) {
        console.error('[LeaderElection] Renew failed:', err.message);
        clearInterval(this.renewInterval);
        this.isLeader = false;
        onLoseLeader();
      }
    }, intervalMs);
  }
}
```

Leader election ensures only one pod reconciles at a time while others sit in hot-standby, ready to take over within `leaseDurationSeconds`.

---

## Step 7: The Main Entry Point

```typescript
// src/operator.ts
import * as k8s from '@kubernetes/client-node';
import * as http from 'http';
import { createScalerInformer } from './informer';
import { DatabaseConnectionController } from './controller';
import { LeaderElector } from './leaderElection';
import { DatabaseConnectionScaler } from './types';

const NAMESPACE  = process.env.WATCH_NAMESPACE ?? 'default';
const LEASE_NAME = 'db-connection-scaler-leader';

async function main() {
  const kc = new k8s.KubeConfig();
  kc.loadFromDefault(); // Uses in-cluster config when running as a pod, ~/.kube/config locally

  const controller = new DatabaseConnectionController(kc);
  const elector    = new LeaderElector(kc, { namespace: NAMESPACE, leaseName: LEASE_NAME });

  let informer: k8s.Informer<DatabaseConnectionScaler> | null = null;

  const onBecomeLeader = async () => {
    console.log('[Operator] Starting informer as leader');
    informer = createScalerInformer(kc, NAMESPACE, {
      onAdd:    (obj) => controller.reconcile(obj),
      onModify: (obj) => controller.reconcile(obj),
      onDelete: (obj) => console.log(`[Operator] Deleted: ${obj.metadata.name}`),
    });
    await informer.start();
  };

  const onLoseLeader = () => {
    console.log('[Operator] Stopping informer (lost leadership)');
    informer?.stop();
    informer = null;
  };

  // Health probe server — required for Kubernetes liveness/readiness checks
  const healthServer = http.createServer((req, res) => {
    if (req.url === '/healthz' || req.url === '/readyz') {
      res.writeHead(200);
      res.end('ok');
    } else {
      res.writeHead(404);
      res.end('not found');
    }
  });
  healthServer.listen(8080, () => console.log('[Operator] Health server on :8080'));

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    console.log(`[Operator] Received ${signal}, shutting down`);
    informer?.stop();
    healthServer.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT',  () => shutdown('SIGINT'));

  await elector.run(onBecomeLeader, onLoseLeader);
}

main().catch((err) => {
  console.error('[Operator] Fatal:', err);
  process.exit(1);
});
```

The health probe at `/healthz` and `/readyz` is what Kubernetes uses to determine whether to send traffic and whether to restart the pod. Without it, your operator's pod will be constantly killed.

---

## Step 8: RBAC — Least Privilege Permissions

```yaml
# manifests/rbac.yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: db-connection-scaler
  namespace: default
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: db-connection-scaler
rules:
  - apiGroups: [ops.example.com]
    resources: [databaseconnectionscalers]
    verbs: [get, list, watch]
  - apiGroups: [ops.example.com]
    resources: [databaseconnectionscalers/status]
    verbs: [patch, update]
  - apiGroups: [apps]
    resources: [deployments]
    verbs: [get, list, watch]
  - apiGroups: [""]
    resources: [configmaps]
    verbs: [get, list, watch, patch, update]
  - apiGroups: [coordination.k8s.io]
    resources: [leases]
    verbs: [get, create, update, patch]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRoleBinding
metadata:
  name: db-connection-scaler
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: ClusterRole
  name: db-connection-scaler
subjects:
  - kind: ServiceAccount
    name: db-connection-scaler
    namespace: default
```

Grant only what the operator needs. The `coordination.k8s.io/leases` permission is required for leader election.

---

## Step 9: Testing Locally with kind

`kind` (Kubernetes IN Docker) runs a full cluster inside containers — no cloud account needed.

```bash
# Install kind
brew install kind          # macOS
# OR: go install sigs.k8s.io/kind@latest

# Create a local cluster
kind create cluster --name operator-dev

# Install the CRD
kubectl apply -f manifests/crd.yaml
kubectl apply -f manifests/rbac.yaml

# Run the operator outside the cluster (development mode)
WATCH_NAMESPACE=default npx ts-node src/operator.ts
```

Now create a test resource:

```yaml
# test-resource.yaml
apiVersion: ops.example.com/v1alpha1
kind: DatabaseConnectionScaler
metadata:
  name: my-db-scaler
  namespace: default
spec:
  targetDeployment: my-app
  pgbouncerConfigMap: pgbouncer-config
  minConnections: 10
  maxConnections: 200
  connectionsPerPod: 5
```

And a fake PgBouncer ConfigMap to test against:

```bash
kubectl create configmap pgbouncer-config \
  --from-literal='pgbouncer.ini=[pgbouncer]
listen_port = 5432
max_client_conn = 10
default_pool_size = 5
pool_mode = transaction'

kubectl create deployment my-app --image=nginx --replicas=3
kubectl apply -f test-resource.yaml
```

Watch the operator output — it should log the scale from 10 → 15 (3 pods × 5 connections/pod) and patch the ConfigMap. Verify:

```bash
kubectl get dcs my-db-scaler -o jsonpath='{.status}'
kubectl get configmap pgbouncer-config -o jsonpath='{.data.pgbouncer\.ini}'
```

### Writing a Controller Unit Test

```typescript
// test/controller.test.ts
import { DatabaseConnectionController } from '../src/controller';
import * as k8s from '@kubernetes/client-node';

jest.mock('@kubernetes/client-node');

describe('DatabaseConnectionController', () => {
  let controller: DatabaseConnectionController;
  let mockAppsApi: any;
  let mockCoreApi: any;
  let mockCustomApi: any;

  beforeEach(() => {
    const kc = new k8s.KubeConfig();
    mockAppsApi   = { readNamespacedDeployment: jest.fn() };
    mockCoreApi   = { readNamespacedConfigMap: jest.fn(), patchNamespacedConfigMap: jest.fn() };
    mockCustomApi = { patchNamespacedCustomObjectStatus: jest.fn() };

    jest.spyOn(kc, 'makeApiClient').mockImplementation((ApiClass: any) => {
      if (ApiClass === k8s.AppsV1Api)      return mockAppsApi;
      if (ApiClass === k8s.CoreV1Api)      return mockCoreApi;
      if (ApiClass === k8s.CustomObjectsApi) return mockCustomApi;
    });

    controller = new DatabaseConnectionController(kc);
  });

  it('scales connections based on ready replica count', async () => {
    mockAppsApi.readNamespacedDeployment.mockResolvedValue({
      body: { status: { readyReplicas: 4 } }
    });
    mockCoreApi.readNamespacedConfigMap.mockResolvedValue({
      body: { data: { 'pgbouncer.ini': '[pgbouncer]\nmax_client_conn = 10\n' } }
    });
    mockCoreApi.patchNamespacedConfigMap.mockResolvedValue({});
    mockCustomApi.patchNamespacedCustomObjectStatus.mockResolvedValue({});

    await controller.reconcile({
      apiVersion: 'ops.example.com/v1alpha1',
      kind: 'DatabaseConnectionScaler',
      metadata: { name: 'test', namespace: 'default' },
      spec: { targetDeployment: 'my-app', pgbouncerConfigMap: 'pgbouncer-config',
              minConnections: 10, maxConnections: 200, connectionsPerPod: 5 }
    });

    // 4 pods × 5 connections = 20
    expect(mockCoreApi.patchNamespacedConfigMap).toHaveBeenCalledWith(
      'pgbouncer-config', 'default',
      expect.objectContaining({
        data: expect.objectContaining({
          'pgbouncer.ini': expect.stringContaining('max_client_conn = 20')
        })
      }),
      expect.anything(), expect.anything(), expect.anything(), expect.anything(), expect.anything()
    );
  });

  it('is a no-op when connections are already correct', async () => {
    mockAppsApi.readNamespacedDeployment.mockResolvedValue({
      body: { status: { readyReplicas: 2 } }
    });
    mockCoreApi.readNamespacedConfigMap.mockResolvedValue({
      body: { data: { 'pgbouncer.ini': '[pgbouncer]\nmax_client_conn = 10\n' } }
    });
    mockCustomApi.patchNamespacedCustomObjectStatus.mockResolvedValue({});

    await controller.reconcile({
      apiVersion: 'ops.example.com/v1alpha1',
      kind: 'DatabaseConnectionScaler',
      metadata: { name: 'test', namespace: 'default' },
      spec: { targetDeployment: 'my-app', pgbouncerConfigMap: 'pgbouncer-config',
              minConnections: 10, maxConnections: 200, connectionsPerPod: 5 }
    });

    // 2 pods × 5 = 10, which equals current — no patch
    expect(mockCoreApi.patchNamespacedConfigMap).not.toHaveBeenCalled();
  });
});
```

---

## Production Considerations

**Requeue vs. event-driven**: The informer triggers reconciliation on every resource change, but you also want to requeue on a schedule (e.g., every 30 seconds) to catch drift. Add a `setInterval` that calls `reconcile` for all cached resources:

```typescript
setInterval(() => {
  for (const resource of informer.list()) {
    controller.reconcile(resource);
  }
}, 30_000);
```

**Finalizers**: If your operator creates external resources (cloud databases, DNS records), use finalizers to clean them up on deletion:

```typescript
if (resource.metadata.deletionTimestamp) {
  await cleanupExternalResources(resource);
  await removeFinalizerFromResource(resource);
  return;
}
await ensureFinalizerPresent(resource);
```

**Metrics**: Expose Prometheus metrics for reconcile duration, error rate, and queue depth using the `prom-client` package. Mount a `/metrics` endpoint alongside `/healthz`.

**Generation tracking**: Avoid reconciling on status-only updates (which would cause an infinite loop) by checking `metadata.generation`. If generation hasn't changed since your last processed generation, skip.

---

## Summary

You've built a complete Kubernetes operator in Node.js: a CRD that teaches Kubernetes about `DatabaseConnectionScaler` objects, an informer that watches for changes without constant polling, a controller with idempotent reconciliation and exponential backoff, leader election via Kubernetes Leases, and health probes for production readiness.

The pattern is universal. Swap out the PgBouncer logic for auto-creating AWS RDS parameter groups, managing Redis ACLs, adjusting Nginx rate-limit configs — any infrastructure that needs to react to cluster state can become an operator.

The full source is at [github.com/chengyixu/k8s-db-operator-nodejs](https://github.com/chengyixu/k8s-db-operator-nodejs).
