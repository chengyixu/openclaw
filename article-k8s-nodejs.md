# Kubernetes for Node.js Developers: Deployments, Health Checks, and Zero-Downtime Updates

Running a Node.js app in production used to mean SSH-ing into a VPS, running `pm2 start app.js`, and hoping for the best. Today, teams deploying at any meaningful scale are reaching for Kubernetes — and for good reason. Kubernetes gives you declarative infrastructure, automatic restarts, horizontal autoscaling, secret management, and rolling updates with zero downtime, all out of the box.

But Kubernetes can feel overwhelming when you're coming from a Node.js background. The YAML files multiply quickly, the abstractions stack on top of each other, and a misconfigured health check can silently keep your pods in a crash loop for hours. This guide cuts through the noise. We'll cover every piece you need to ship and operate a production Node.js service on Kubernetes — Deployments, health probes, rolling updates, HPA, ConfigMaps and Secrets — with concrete YAML you can drop into your own projects.

---

## What You Need Before You Start

You'll need:

- A working `kubectl` installation pointed at a cluster (minikube, kind, or a managed cloud cluster all work)
- A Node.js app containerized with Docker
- Basic familiarity with `kubectl get`, `kubectl apply`, and reading pod logs

The cluster doesn't need to be large. Every example in this article works on a single-node minikube cluster.

---

## Deployments vs. StatefulSets: Choosing the Right Controller

The most important decision when deploying a Node.js service is choosing the right *workload controller*. The two you'll encounter most often are **Deployment** and **StatefulSet**. They look similar in YAML but behave very differently at runtime.

### Deployments: The Default for Stateless Services

A Deployment manages a set of identical, interchangeable pods. Kubernetes makes no guarantees about pod identity — if a pod dies, the replacement gets a new name, a new IP, and no memory of what came before. That's a feature, not a bug, for stateless applications.

Node.js HTTP servers, REST APIs, GraphQL services, background job processors that pull from a queue — all of these are stateless in the sense that any pod can handle any request. Use a Deployment for all of them.

```yaml
# deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: node-api
  labels:
    app: node-api
spec:
  replicas: 3
  selector:
    matchLabels:
      app: node-api
  template:
    metadata:
      labels:
        app: node-api
    spec:
      containers:
        - name: node-api
          image: ghcr.io/your-org/node-api:1.4.2
          ports:
            - containerPort: 3000
          resources:
            requests:
              cpu: "100m"
              memory: "128Mi"
            limits:
              cpu: "500m"
              memory: "256Mi"
```

A few things worth noting here:

- **`replicas: 3`** gives you fault tolerance. Even if one pod is restarting, two continue serving traffic.
- **`selector.matchLabels`** must match **`template.metadata.labels`** exactly — this is how the Deployment knows which pods it owns.
- **`resources.requests`** are the values the scheduler uses to place pods on nodes. Setting them is not optional in production; without them, the scheduler is flying blind.

### StatefulSets: When Identity and Storage Matter

StatefulSets give each pod a stable, predictable DNS name (`pod-0`, `pod-1`, …) and, when combined with PersistentVolumeClaims, stable storage that survives pod restarts. Use them when:

- You're running a database process inside the cluster (MongoDB, PostgreSQL)
- Your application uses a sticky session that must survive a pod restart
- You need pods to start or stop in a specific order

For most Node.js applications, a StatefulSet is the wrong choice — it adds operational complexity without benefit. The main gotcha: StatefulSet pods do not get replaced in a rolling fashion the same way Deployments do, and their PVCs are never automatically deleted, even after you delete the StatefulSet itself.

The rule of thumb: **stateless Node.js service → Deployment. Anything that writes to disk or needs a stable identity → StatefulSet.**

---

## Readiness and Liveness Probes

This is the section most tutorials skip, and it's why most teams have their first production incident on Kubernetes within a month of going live.

Kubernetes sends traffic to a pod the moment the container process starts — unless you tell it not to. A Node.js app that takes five seconds to connect to its database will receive and drop requests during those five seconds. Health probes fix this.

There are three probe types:

| Probe | Question it answers | Failure action |
|---|---|---|
| **readinessProbe** | Is this pod ready to serve traffic? | Remove from Service endpoints |
| **livenessProbe** | Is this pod alive and not stuck? | Kill and restart the container |
| **startupProbe** | Has the container finished its initial startup? | Delay liveness checks until it passes |

### The Correct Probe Setup for a Node.js Service

Your Node.js app needs to expose two endpoints. Here's a minimal Express implementation:

```javascript
// healthcheck.js — mount this in your main app
const router = require('express').Router();

let isReady = false;

// Call this once your DB connections, caches, and queues are established
function markReady() {
  isReady = true;
}

router.get('/healthz/live', (req, res) => {
  // Liveness: am I responding at all?
  res.status(200).json({ status: 'alive' });
});

router.get('/healthz/ready', async (req, res) => {
  // Readiness: are my dependencies connected?
  if (!isReady) {
    return res.status(503).json({ status: 'not ready' });
  }
  try {
    await db.raw('SELECT 1'); // quick DB ping
    res.status(200).json({ status: 'ready' });
  } catch (err) {
    res.status(503).json({ status: 'db unavailable', error: err.message });
  }
});

module.exports = { router, markReady };
```

And in your Deployment spec, configure the probes to use these endpoints:

```yaml
# deployment-with-probes.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: node-api
spec:
  replicas: 3
  selector:
    matchLabels:
      app: node-api
  template:
    metadata:
      labels:
        app: node-api
    spec:
      containers:
        - name: node-api
          image: ghcr.io/your-org/node-api:1.4.2
          ports:
            - containerPort: 3000
          startupProbe:
            httpGet:
              path: /healthz/live
              port: 3000
            failureThreshold: 30   # 30 × 2s = 60s to start
            periodSeconds: 2
          livenessProbe:
            httpGet:
              path: /healthz/live
              port: 3000
            initialDelaySeconds: 0  # startupProbe handles the delay
            periodSeconds: 10
            failureThreshold: 3
          readinessProbe:
            httpGet:
              path: /healthz/ready
              port: 3000
            periodSeconds: 5
            failureThreshold: 2
            successThreshold: 1
```

**Why the `startupProbe` matters:** Without it, Kubernetes will run your `livenessProbe` immediately after the container starts. If your app takes longer than `initialDelaySeconds + (failureThreshold × periodSeconds)` to boot (common with large apps that eagerly warm caches), Kubernetes kills it and starts a restart loop. The `startupProbe` prevents this by blocking liveness checks until startup succeeds.

**The `readinessProbe` failure path:** When a readiness probe fails, the pod is removed from the Service's endpoint slice. Traffic stops flowing to it immediately. The pod is not killed. This is exactly what you want during a database failover or cache warm-up — pause traffic to the affected pod without killing it.

### Common Probe Mistakes

- **Using the same endpoint for liveness and readiness.** Readiness should check external dependencies (DB, cache). Liveness should only check that the process itself is alive. If your DB goes down and your liveness probe hits the DB, all pods get killed simultaneously.
- **Setting `failureThreshold: 1` on liveness.** A single slow response kills your pod. Use 3 or higher.
- **No `startupProbe` with a slow-starting app.** The crash loop described above.

---

## Rolling Updates and Zero-Downtime Deploys

Kubernetes Deployments have a built-in rolling update mechanism. When you update the image tag in your Deployment spec and apply it, Kubernetes:

1. Creates a new ReplicaSet for the new version
2. Scales it up one pod at a time
3. Waits for each new pod to pass its readiness probe
4. Scales down the old ReplicaSet one pod at a time

The result: your service is always serving traffic during a deploy, with some pods on the old version and some on the new version simultaneously (this is why your API should be backward-compatible across at least one version).

You control the rollout behavior with `strategy`:

```yaml
# deployment-rollout.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: node-api
spec:
  replicas: 4
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0    # Never reduce capacity below 4 replicas
      maxSurge: 1          # Allow 5 pods temporarily during rollout
  selector:
    matchLabels:
      app: node-api
  template:
    metadata:
      labels:
        app: node-api
    spec:
      terminationGracePeriodSeconds: 30
      containers:
        - name: node-api
          image: ghcr.io/your-org/node-api:1.4.2
          lifecycle:
            preStop:
              exec:
                command: ["/bin/sh", "-c", "sleep 5"]
          readinessProbe:
            httpGet:
              path: /healthz/ready
              port: 3000
            periodSeconds: 5
            failureThreshold: 2
```

**`maxUnavailable: 0`** is the key to zero-downtime. It tells Kubernetes: never take a pod out of rotation until a replacement is ready. Combined with a proper `readinessProbe`, this guarantees continuity.

**The `preStop` sleep hack:** When Kubernetes removes a pod from the Service endpoints and sends SIGTERM, there's a small race condition — some requests in-flight at the load balancer level may still be routed to the dying pod for a second or two. Adding a 5-second `preStop` sleep gives the load balancer time to drain those connections before the Node.js process starts shutting down.

**Graceful shutdown in Node.js:** Your app also needs to handle SIGTERM properly:

```javascript
// graceful-shutdown.js
const server = require('./server');

process.on('SIGTERM', () => {
  console.log('SIGTERM received, starting graceful shutdown');
  server.close(() => {
    console.log('HTTP server closed');
    // Close DB connections, flush queues, etc.
    process.exit(0);
  });

  // Force exit if shutdown takes too long
  setTimeout(() => {
    console.error('Forced shutdown after timeout');
    process.exit(1);
  }, 25000); // 5s less than terminationGracePeriodSeconds
});
```

### Rollback in One Command

If a bad deploy goes out, rolling back is immediate:

```bash
# Roll back to the previous version
kubectl rollout undo deployment/node-api

# Roll back to a specific revision
kubectl rollout undo deployment/node-api --to-revision=3

# Check rollout history
kubectl rollout history deployment/node-api

# Watch the rollout as it happens
kubectl rollout status deployment/node-api --watch
```

The rollout history is stored in the cluster. You can review it at any time and understand exactly which image was running at each revision.

---

## Horizontal Pod Autoscaler

Manual replica counts work at a small scale. Beyond that, you want the cluster to add capacity when load spikes and remove it when load drops. That's what the Horizontal Pod Autoscaler (HPA) does.

The HPA watches a metric (CPU utilization is the default, but custom metrics are supported) and adjusts the Deployment's replica count to keep that metric near a target value.

```yaml
# hpa.yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: node-api-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: node-api
  minReplicas: 2
  maxReplicas: 20
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 60
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 70
```

**Prerequisites:** The Metrics Server must be installed in your cluster. On managed clusters (EKS, GKE, AKS), it's usually pre-installed. On minikube: `minikube addons enable metrics-server`.

**Tuning `averageUtilization: 60`:** This means "add more pods when average CPU across all pods exceeds 60% of their CPU request." Setting this too low triggers constant scaling churn. Setting it too high means you're running hot and will drop requests under sudden spikes. 60–70% is a reasonable starting point.

**`minReplicas: 2`** ensures you always have at least two pods — important for fault tolerance even at low load. Setting this to 1 means a single pod failure during off-hours takes your service offline until the HPA reacts.

Check HPA status:

```bash
kubectl get hpa node-api-hpa
# NAME           REFERENCE             TARGETS         MINPODS   MAXPODS   REPLICAS
# node-api-hpa   Deployment/node-api   42%/60%         2         20        4
```

---

## ConfigMaps and Secrets

Hard-coding environment-specific configuration (database URLs, feature flags, third-party API endpoints) into your container image is an antipattern. ConfigMaps and Secrets let you separate configuration from code.

### ConfigMaps for Non-Sensitive Config

```yaml
# configmap.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: node-api-config
data:
  NODE_ENV: "production"
  LOG_LEVEL: "info"
  PORT: "3000"
  DB_POOL_MIN: "2"
  DB_POOL_MAX: "10"
  CACHE_TTL_SECONDS: "300"
```

Reference the ConfigMap in your Deployment using `envFrom` to inject all keys as environment variables:

```yaml
# deployment-with-config.yaml
spec:
  containers:
    - name: node-api
      image: ghcr.io/your-org/node-api:1.4.2
      envFrom:
        - configMapRef:
            name: node-api-config
        - secretRef:
            name: node-api-secrets
      env:
        # Override a single value from the ConfigMap with a pod-specific value
        - name: POD_NAME
          valueFrom:
            fieldRef:
              fieldPath: metadata.name
```

### Secrets for Sensitive Values

Kubernetes Secrets are base64-encoded by default, which is not encryption. For real security, enable encryption at rest in your cluster, or use an external secrets manager (AWS Secrets Manager, HashiCorp Vault) with the External Secrets Operator. That said, Secrets still provide a clean interface for injecting credentials:

```bash
# Create a secret imperatively (avoids putting credentials in YAML files)
kubectl create secret generic node-api-secrets \
  --from-literal=DATABASE_URL="postgres://user:pass@host:5432/mydb" \
  --from-literal=JWT_SECRET="$(openssl rand -hex 32)" \
  --from-literal=REDIS_URL="redis://:password@redis-host:6379"
```

Or declaratively (use sealed-secrets or external-secrets in practice):

```yaml
# secret.yaml — DO NOT commit plaintext secrets to git
apiVersion: v1
kind: Secret
metadata:
  name: node-api-secrets
type: Opaque
stringData:
  DATABASE_URL: "postgres://user:pass@host:5432/mydb"
  JWT_SECRET: "replace-with-generated-secret"
  REDIS_URL: "redis://:password@redis-host:6379"
```

**Important:** `stringData` accepts plain strings and handles the base64 encoding for you. The stored Secret in etcd will have base64-encoded values. When injected as environment variables, your Node.js process sees the original plain text — `process.env.DATABASE_URL` works exactly as you'd expect.

### Volume-Mounted ConfigMaps

For larger configuration (nginx config, app config files), mount the ConfigMap as a volume instead of environment variables:

```yaml
spec:
  volumes:
    - name: app-config
      configMap:
        name: node-api-config-files
  containers:
    - name: node-api
      volumeMounts:
        - name: app-config
          mountPath: /app/config
          readOnly: true
```

Files in `/app/config` are automatically updated when the ConfigMap changes — no pod restart required. Your Node.js app can watch the config directory with `fs.watch` for live config reloading.

---

## Practical kubectl Commands for Daily Operations

Once your Deployment is running, you'll use these commands constantly.

```bash
# Get a quick overview of your deployment
kubectl get deployment node-api
kubectl get pods -l app=node-api
kubectl get pods -l app=node-api -o wide  # shows node each pod is on

# Stream logs from all pods simultaneously
kubectl logs -l app=node-api --follow --tail=100

# Exec into a running pod for debugging
kubectl exec -it $(kubectl get pods -l app=node-api -o name | head -1) -- sh

# Describe a pod to see events (great for debugging probe failures)
kubectl describe pod <pod-name>

# Force a rolling restart without changing the image
kubectl rollout restart deployment/node-api

# Scale manually (HPA will take over if configured)
kubectl scale deployment node-api --replicas=6

# Patch the image in-place to trigger a rollout
kubectl set image deployment/node-api node-api=ghcr.io/your-org/node-api:1.4.3

# Check resource usage across pods
kubectl top pods -l app=node-api

# Port-forward to a pod for local debugging
kubectl port-forward deployment/node-api 3000:3000

# Get all resources related to your app
kubectl get all -l app=node-api
```

**Debugging crash loops:** The most common scenario when starting out is `CrashLoopBackOff`. The pod starts, crashes, Kubernetes waits an increasing backoff period, tries again. Run `kubectl describe pod <pod-name>` to see the exit code and events, then `kubectl logs <pod-name> --previous` to see the logs from the crashed container.

---

## Putting It All Together: A Production-Ready Deployment

Here's a complete Deployment manifest that incorporates everything covered in this article:

```yaml
# node-api-production.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: node-api
  labels:
    app: node-api
    version: "1.4.2"
spec:
  replicas: 3
  revisionHistoryLimit: 5
  selector:
    matchLabels:
      app: node-api
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0
      maxSurge: 1
  template:
    metadata:
      labels:
        app: node-api
        version: "1.4.2"
    spec:
      terminationGracePeriodSeconds: 30
      containers:
        - name: node-api
          image: ghcr.io/your-org/node-api:1.4.2
          ports:
            - containerPort: 3000
          envFrom:
            - configMapRef:
                name: node-api-config
            - secretRef:
                name: node-api-secrets
          resources:
            requests:
              cpu: "100m"
              memory: "128Mi"
            limits:
              cpu: "500m"
              memory: "256Mi"
          lifecycle:
            preStop:
              exec:
                command: ["/bin/sh", "-c", "sleep 5"]
          startupProbe:
            httpGet:
              path: /healthz/live
              port: 3000
            failureThreshold: 30
            periodSeconds: 2
          livenessProbe:
            httpGet:
              path: /healthz/live
              port: 3000
            periodSeconds: 10
            failureThreshold: 3
          readinessProbe:
            httpGet:
              path: /healthz/ready
              port: 3000
            periodSeconds: 5
            failureThreshold: 2
            successThreshold: 1
      affinity:
        podAntiAffinity:
          preferredDuringSchedulingIgnoredDuringExecution:
            - weight: 100
              podAffinityTerm:
                labelSelector:
                  matchExpressions:
                    - key: app
                      operator: In
                      values:
                        - node-api
                topologyKey: kubernetes.io/hostname
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: node-api-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: node-api
  minReplicas: 2
  maxReplicas: 20
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 60
```

The `podAntiAffinity` block is worth calling out: it tells the scheduler to *prefer* placing pods on different nodes. This means a single node failure won't take down all your replicas simultaneously.

---

## What to Learn Next

This guide focused on the core operational patterns. A few adjacent topics to explore once you're comfortable here:

- **Ingress controllers** (nginx-ingress, Traefik) — expose your service to external traffic with TLS termination and path-based routing
- **Namespaces** — isolate environments (staging, production) within a single cluster
- **Network Policies** — restrict which pods can talk to which, a critical security control
- **PodDisruptionBudgets** — guarantee minimum availability during voluntary disruptions like node maintenance
- **Helm** — the de-facto package manager for Kubernetes, lets you template and version your manifests

---

## Conclusion

Kubernetes gives Node.js developers the building blocks for genuinely resilient production deployments, but only if you wire up the pieces correctly. A Deployment with no readiness probe will drop requests on every deploy. A liveness probe that checks an external dependency will cause cascading failures during an outage. A Deployment with no resource requests will get evicted when the node runs low on memory.

The patterns in this article — proper probe separation, `maxUnavailable: 0` rolling updates, graceful SIGTERM handling, HPA with sensible thresholds, and secrets kept out of your image — form the foundation of a production-grade setup. Apply them together and you get a service that deploys safely, scales automatically, and recovers from failures without waking you up at 2 AM.

---

*Wilson Xu is a full-stack engineer who writes about distributed systems, developer tooling, and the Node.js ecosystem.*
