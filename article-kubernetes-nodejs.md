# Kubernetes for Node.js Developers: From Zero to Production

*Published target: Smashing Magazine / Honeybadger / Draft.dev — ~3,100 words*

---

Node.js applications are easy to start but notoriously tricky to run reliably at scale. You nail the code, deploy a single instance, and then traffic spikes, a dependency crashes, or you push a bad build and everything goes down. Kubernetes (K8s) solves these problems at the infrastructure layer so your Node.js app can focus on what it actually does.

This guide is for Node.js developers who have Docker basics down and want to run production workloads on Kubernetes without a DevOps team holding their hand. We will containerize an Express app, write real YAML manifests, set up health checks, configure autoscaling, and manage secrets — everything you need for a real deployment.

---

## 1. Why Kubernetes for Node.js Apps

Node.js is single-threaded. One unhandled promise rejection, one memory leak, or one CPU-bound operation can freeze your entire process. In production, "just run more instances" is the practical answer — but that requires coordination: who starts the extra instances? Who restarts crashed ones? Who routes traffic to only the healthy ones?

Kubernetes does all of that. Concretely, for a Node.js application K8s gives you:

- **Self-healing**: crashed pods restart automatically, with configurable backoff
- **Horizontal scaling**: add or remove replicas based on CPU or custom metrics
- **Zero-downtime deploys**: rolling updates replace old pods gradually, readiness probes gate traffic
- **Unified config management**: ConfigMaps and Secrets replace `.env` files scattered across servers
- **Resource isolation**: CPU and memory limits prevent one runaway service from starving its neighbors

The cost is YAML verbosity and a steeper ops learning curve. This guide minimizes both.

---

## 2. Core Concepts: Pods, Deployments, Services, Ingress

Before writing YAML, you need a mental model of the four objects you will touch every day.

### Pod

The smallest deployable unit. A pod wraps one or more containers that share a network namespace and storage. In practice, almost every pod runs a single container — your Node.js app. You rarely create pods directly; Deployments manage them.

### Deployment

A Deployment declares the desired state: "run 3 replicas of this container image." Kubernetes reconciles reality against that desire continuously. If a pod crashes, the Deployment controller creates a replacement. If you update the image tag, the controller rolls out new pods and drains old ones.

### Service

Pods are ephemeral — they get new IP addresses when restarted. A Service gives you a stable DNS name and IP that load-balances across all healthy pods matching a label selector. Your front-end calls `http://api-service` and never needs to know individual pod IPs.

### Ingress

A Service of type `LoadBalancer` allocates a cloud load balancer per service — expensive at scale. An Ingress object sits in front of multiple services and routes HTTP/S traffic by hostname or path using a single load balancer. For Node.js microservices, Ingress is how you expose the API to the internet.

---

## 3. Containerizing a Node.js/Express App

Start with a minimal Express app:

```
project/
├── src/
│   └── index.js
├── package.json
├── package-lock.json
└── Dockerfile
```

**`src/index.js`**

```javascript
const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

app.get('/ready', (req, res) => {
  // Add real readiness checks here: DB connection, cache, etc.
  res.json({ status: 'ready' });
});

app.get('/api/hello', (req, res) => {
  const name = process.env.APP_GREETING_NAME || 'World';
  res.json({ message: `Hello, ${name}!` });
});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});

// Graceful shutdown — critical for zero-downtime rolling updates
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  server.close(() => {
    console.log('HTTP server closed');
    process.exit(0);
  });
});
```

**`Dockerfile`** — production-grade, multi-stage:

```dockerfile
# ---- Build stage ----
FROM node:20-alpine AS builder
WORKDIR /app

# Copy manifests first — Docker layer cache means npm install only
# reruns when package.json or lock file actually changes
COPY package.json package-lock.json ./
RUN npm ci --only=production

# ---- Runtime stage ----
FROM node:20-alpine AS runtime
WORKDIR /app

# Create a non-root user — never run Node.js as root in production
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

# Copy only the installed node_modules and source from builder
COPY --from=builder /app/node_modules ./node_modules
COPY src/ ./src/
COPY package.json ./

USER appuser

# Expose the port your app listens on
EXPOSE 3000

# Use exec form so SIGTERM reaches Node directly (not through a shell)
CMD ["node", "src/index.js"]
```

Key practices baked in here:

- **Multi-stage build** keeps the final image small — no build tools, no dev dependencies
- **`npm ci` not `npm install`** — deterministic installs, faster in CI
- **Non-root user** — reduces blast radius if a dependency is compromised
- **`CMD` exec form** — ensures Node.js receives SIGTERM for graceful shutdown
- **Alpine base** — ~50 MB vs ~900 MB for the full Debian image

Build and push:

```bash
docker build -t your-registry/nodeapp:1.0.0 .
docker push your-registry/nodeapp:1.0.0
```

---

## 4. Writing Your First Deployment YAML

```yaml
# deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: nodeapp
  labels:
    app: nodeapp
spec:
  replicas: 3
  selector:
    matchLabels:
      app: nodeapp
  template:
    metadata:
      labels:
        app: nodeapp
    spec:
      containers:
        - name: nodeapp
          image: your-registry/nodeapp:1.0.0
          ports:
            - containerPort: 3000
          env:
            - name: NODE_ENV
              value: "production"
            - name: PORT
              value: "3000"
          # Resource limits — covered in detail below
          resources:
            requests:
              cpu: "100m"
              memory: "128Mi"
            limits:
              cpu: "500m"
              memory: "512Mi"
          # Health checks — covered below
          livenessProbe:
            httpGet:
              path: /health
              port: 3000
            initialDelaySeconds: 10
            periodSeconds: 15
          readinessProbe:
            httpGet:
              path: /ready
              port: 3000
            initialDelaySeconds: 5
            periodSeconds: 10
      # Graceful termination — give Node.js time to finish in-flight requests
      terminationGracePeriodSeconds: 30
```

Apply it:

```bash
kubectl apply -f deployment.yaml
kubectl get pods
kubectl rollout status deployment/nodeapp
```

The `selector.matchLabels` field is how the Deployment finds the pods it owns. The `template.metadata.labels` must match exactly. This is a common source of confusion for beginners — if they diverge, `kubectl apply` will reject the manifest.

---

## 5. Services: ClusterIP, NodePort, LoadBalancer

### ClusterIP (internal only)

```yaml
# service-clusterip.yaml
apiVersion: v1
kind: Service
metadata:
  name: nodeapp
spec:
  selector:
    app: nodeapp
  ports:
    - port: 80        # Port other services call
      targetPort: 3000  # Port on the pod
  type: ClusterIP     # Default; no external exposure
```

Use ClusterIP for microservices that communicate only with each other inside the cluster. `http://nodeapp` resolves to this service from any pod.

### NodePort (dev/testing)

```yaml
spec:
  type: NodePort
  ports:
    - port: 80
      targetPort: 3000
      nodePort: 30080   # Static port on every node's external IP
```

Accessible at `<NodeIP>:30080`. Useful for local cluster testing but not for production — it exposes a port on every node and lacks TLS.

### LoadBalancer (cloud production)

```yaml
spec:
  type: LoadBalancer
  ports:
    - port: 443
      targetPort: 3000
```

Provisions a cloud load balancer (AWS ELB, GCP NLB, etc.) automatically. Fine for a single service, but costs money per service. Use Ingress to consolidate.

### Ingress

```yaml
# ingress.yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: nodeapp-ingress
  annotations:
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
spec:
  ingressClassName: nginx
  rules:
    - host: api.yourdomain.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: nodeapp
                port:
                  number: 80
  tls:
    - hosts:
        - api.yourdomain.com
      secretName: nodeapp-tls
```

You need an Ingress controller installed (nginx-ingress is the default choice). One controller, one load balancer, many services.

---

## 6. ConfigMaps and Secrets for Environment Variables

Hardcoding configuration in your Deployment YAML is fine for non-sensitive values during early development, but for anything that changes between environments (dev/staging/prod) or that is sensitive, use ConfigMaps and Secrets.

### ConfigMap — non-sensitive config

```yaml
# configmap.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: nodeapp-config
data:
  APP_GREETING_NAME: "Kubernetes"
  LOG_LEVEL: "info"
  MAX_CONNECTIONS: "100"
```

### Secret — sensitive config

```yaml
# secret.yaml
apiVersion: v1
kind: Secret
metadata:
  name: nodeapp-secrets
type: Opaque
stringData:
  DATABASE_URL: "postgresql://user:password@db-host:5432/appdb"
  JWT_SECRET: "your-jwt-secret-here"
  REDIS_URL: "redis://:password@redis-host:6379"
```

> Note: `stringData` lets you write plain text; Kubernetes base64-encodes it automatically. In real projects use Sealed Secrets, External Secrets Operator, or Vault to keep plaintext out of Git.

### Mounting both in your Deployment

```yaml
spec:
  containers:
    - name: nodeapp
      image: your-registry/nodeapp:1.0.0
      envFrom:
        - configMapRef:
            name: nodeapp-config
        - secretRef:
            name: nodeapp-secrets
      # For a single value from a ConfigMap or Secret:
      env:
        - name: MY_POD_NAME
          valueFrom:
            fieldRef:
              fieldPath: metadata.name
```

`envFrom` injects every key in the ConfigMap/Secret as an environment variable. Your `process.env.DATABASE_URL` just works — no code changes.

---

## 7. Health Checks: Liveness and Readiness Probes

Kubernetes uses two types of probes to manage pod lifecycle. Getting these wrong is one of the most common sources of production incidents.

**Liveness probe** — answers: "Is this process alive or should I restart it?" If it fails, the pod is killed and restarted. Point it at a cheap endpoint that only returns unhealthy if the process is truly wedged (stuck in a loop, deadlocked, etc.).

**Readiness probe** — answers: "Should traffic be sent to this pod right now?" If it fails, the pod is removed from the Service's load balancer but not restarted. Use this to signal that the pod is still warming up (loading caches, connecting to DB) or temporarily overloaded.

```javascript
// Separate liveness and readiness endpoints
let isReady = false;
let dbConnected = false;

// Simulate startup work
setTimeout(() => {
  dbConnected = true;
  isReady = true;
  console.log('Application ready');
}, 3000);

// Liveness: fail only if process is truly broken
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'alive', uptime: process.uptime() });
});

// Readiness: fail until all dependencies are up
app.get('/ready', (req, res) => {
  if (isReady && dbConnected) {
    res.status(200).json({ status: 'ready' });
  } else {
    res.status(503).json({ status: 'not ready', dbConnected });
  }
});
```

```yaml
livenessProbe:
  httpGet:
    path: /health
    port: 3000
  initialDelaySeconds: 10    # Wait before first check (app startup time)
  periodSeconds: 15           # Check every 15 seconds
  failureThreshold: 3         # Restart after 3 consecutive failures
  timeoutSeconds: 5

readinessProbe:
  httpGet:
    path: /ready
    port: 3000
  initialDelaySeconds: 5
  periodSeconds: 10
  failureThreshold: 2
  successThreshold: 1
```

**Common mistake**: using the same endpoint for both probes. If your DB goes down and liveness fails, Kubernetes will restart all your pods in a loop — making an outage catastrophically worse. Liveness should only fail for unrecoverable states; readiness handles dependencies.

---

## 8. Horizontal Pod Autoscaling

HPA watches resource metrics and adjusts replica count automatically.

First, install the Metrics Server if it is not already running:

```bash
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml
```

Then create the HPA:

```yaml
# hpa.yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: nodeapp-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: nodeapp
  minReplicas: 2
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 60   # Scale up when avg CPU > 60%
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 75   # Scale up when avg memory > 75%
```

```bash
kubectl apply -f hpa.yaml
kubectl get hpa nodeapp-hpa --watch
```

For the HPA to work, your Deployment **must** have resource requests set (CPU at minimum). Without requests, the metrics server cannot calculate utilization percentages.

Node.js tip: since Node is single-threaded, CPU-based autoscaling works well for I/O-bound workloads. For CPU-bound workloads (image processing, heavy computation), consider `cluster` mode or worker threads inside the container to saturate the CPU limit before the HPA fires.

---

## 9. Rolling Updates and Rollbacks

By default, Kubernetes uses a `RollingUpdate` strategy: it spins up new pods before terminating old ones, maintaining availability throughout the deploy.

```yaml
spec:
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 1   # At most 1 pod unavailable at any time
      maxSurge: 1         # At most 1 extra pod above desired count
```

To update your app:

```bash
# Option 1: Update the image in your YAML and apply
kubectl apply -f deployment.yaml

# Option 2: Quick image update (use with care — diverges from YAML)
kubectl set image deployment/nodeapp nodeapp=your-registry/nodeapp:1.1.0

# Watch the rollout
kubectl rollout status deployment/nodeapp
```

If something goes wrong, rollback is one command:

```bash
# Roll back to the previous revision
kubectl rollout undo deployment/nodeapp

# Roll back to a specific revision
kubectl rollout history deployment/nodeapp
kubectl rollout undo deployment/nodeapp --to-revision=2
```

Kubernetes keeps rollout history (default: 10 revisions). Combined with readiness probes, a bad deploy that fails health checks will automatically pause — new pods never become Ready, so the rollout halts without taking down the currently running pods. You get a warning, not an outage.

---

## 10. Resource Limits and Requests

Every production pod should have both `requests` and `limits` set.

```yaml
resources:
  requests:
    cpu: "100m"      # 100 millicores = 0.1 CPU
    memory: "128Mi"  # 128 mebibytes
  limits:
    cpu: "500m"      # 0.5 CPU max
    memory: "512Mi"  # 512 MiB max — OOM kill above this
```

**Requests** are what the pod is *guaranteed* — the scheduler only places a pod on a node that has this much available. **Limits** are the *ceiling* — the pod is throttled (CPU) or killed (memory) if it exceeds them.

For Node.js specifically:

- **Memory limit = your Node.js heap + overhead.** Node's default V8 heap is ~1.4 GB on 64-bit. If your limit is 512Mi, explicitly set `--max-old-space-size=400` so V8 GC triggers before the OOM killer does:

```yaml
command: ["node", "--max-old-space-size=400", "src/index.js"]
```

- **CPU throttling does not kill the process** — it just slows it down. Set CPU limits generously or expect occasional slowness under bursty load.
- **Set requests = ~50-80% of limits** as a starting point. Benchmark under realistic load and tune.

A `LimitRange` object can enforce defaults cluster-wide so pods without explicit limits still get sane values:

```yaml
apiVersion: v1
kind: LimitRange
metadata:
  name: default-limits
  namespace: default
spec:
  limits:
    - type: Container
      default:
        cpu: "500m"
        memory: "256Mi"
      defaultRequest:
        cpu: "100m"
        memory: "128Mi"
```

---

## 11. Local Development with minikube or kind

You do not need a cloud cluster to develop Kubernetes manifests. Two tools make local work fast.

### minikube

```bash
# Install (macOS)
brew install minikube

# Start a local cluster (uses Docker Desktop VM)
minikube start --cpus=4 --memory=8192

# Enable ingress addon
minikube addons enable ingress

# Point your shell's Docker daemon to minikube's
eval $(minikube docker-env)

# Build image directly into minikube — no registry push needed
docker build -t nodeapp:local .

# Update deployment to use local image
kubectl set image deployment/nodeapp nodeapp=nodeapp:local
kubectl patch deployment nodeapp -p '{"spec":{"template":{"spec":{"containers":[{"name":"nodeapp","imagePullPolicy":"Never"}]}}}}'

# Access your app
minikube service nodeapp --url
```

### kind (Kubernetes IN Docker)

kind runs a cluster inside Docker containers — faster startup, lower memory than minikube, ideal for CI:

```bash
# Install
brew install kind

# Create cluster with a local registry
cat <<EOF | kind create cluster --config=-
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
nodes:
  - role: control-plane
  - role: worker
  - role: worker
EOF

# Load a local image without a registry
kind load docker-image nodeapp:local

# Apply all manifests
kubectl apply -f deployment.yaml -f service-clusterip.yaml -f configmap.yaml -f secret.yaml -f hpa.yaml

# Port-forward to test
kubectl port-forward service/nodeapp 8080:80
# Now: curl http://localhost:8080/api/hello
```

### Tilt for a fast inner loop

For active development, [Tilt](https://tilt.dev/) watches your files and rebuilds/redeploys automatically:

```python
# Tiltfile
docker_build('nodeapp', '.')
k8s_yaml(['deployment.yaml', 'service-clusterip.yaml', 'configmap.yaml'])
k8s_resource('nodeapp', port_forwards='3000:3000')
```

```bash
tilt up
# Edit code → Tilt rebuilds image → reloads pod → ~5 second cycle
```

---

## Putting It All Together

Here is the full apply sequence for a production-ready deployment:

```bash
# 1. Namespace (isolate from other workloads)
kubectl create namespace production

# 2. Config and secrets first (Deployment depends on them)
kubectl apply -n production -f configmap.yaml
kubectl apply -n production -f secret.yaml

# 3. Deployment
kubectl apply -n production -f deployment.yaml

# 4. Service
kubectl apply -n production -f service-clusterip.yaml

# 5. Ingress
kubectl apply -n production -f ingress.yaml

# 6. Autoscaler (requires Metrics Server)
kubectl apply -n production -f hpa.yaml

# Verify everything is running
kubectl get all -n production
kubectl describe deployment nodeapp -n production
```

A health check of your running system:

```bash
# Pod logs
kubectl logs -n production -l app=nodeapp --tail=50 -f

# Pod resource usage
kubectl top pods -n production

# Describe a specific pod (includes events, probe status)
kubectl describe pod -n production <pod-name>

# Exec into a pod for debugging
kubectl exec -n production -it <pod-name> -- sh
```

---

## Summary

You now have a complete Kubernetes setup for a Node.js application:

| Component | What it does |
|---|---|
| Dockerfile | Multi-stage, non-root, graceful shutdown |
| Deployment | 3 replicas, rolling update strategy |
| Service | Stable internal DNS + load balancing |
| Ingress | Single load balancer, TLS termination |
| ConfigMap | Non-sensitive environment variables |
| Secret | Sensitive credentials (use Sealed Secrets in real projects) |
| Liveness probe | Restart truly broken pods |
| Readiness probe | Gate traffic until dependencies are ready |
| HPA | Auto-scale on CPU/memory, min 2 / max 10 replicas |
| Resource limits | Memory ceiling + explicit V8 heap size |
| Local dev | minikube or kind + Tilt for fast iteration |

Kubernetes has a reputation for complexity, and some of that reputation is earned. But the core loop — write a Deployment, expose it with a Service, add health checks, set resource limits — is straightforward once you have done it once. Everything after that is refinement. Start with these manifests, run them in minikube, break things intentionally (delete pods, spike CPU), and watch Kubernetes fix them. That hands-on intuition is worth more than any amount of documentation.

---

*Wilson Xu is a software engineer with 5+ years building Node.js services and distributed systems. He writes about backend engineering, DevOps, and developer tooling.*
