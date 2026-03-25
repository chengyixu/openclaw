# Kubernetes for Node.js Developers: From Zero to Production

**Target:** Draft.dev / Honeybadger | **Words:** ~3,000 | **Category:** Infrastructure

---

## Introduction

You've containerized your Node.js app with Docker. Now what? Running a single `docker run` command works fine on your laptop, but in production you need automatic restarts, rolling deployments, horizontal scaling, TLS termination, and secrets management — all without waking up at 3am.

That's exactly what Kubernetes delivers. But Kubernetes has a reputation for complexity that scares away developers. This guide cuts through the noise. By the end, you'll have a production-grade Node.js application running on Kubernetes with zero-downtime deployments, autoscaling, and proper secret handling — and you'll understand every line.

---

## Prerequisites

- Docker installed locally
- A Kubernetes cluster (we'll use **minikube** locally, and reference **GKE/EKS** for production)
- `kubectl` CLI installed
- A sample Node.js app (we'll build one)

Install the tools:

```bash
# macOS
brew install kubectl minikube

# Start local cluster
minikube start --driver=docker --cpus=4 --memory=8g

# Verify
kubectl cluster-info
kubectl get nodes
```

---

## The Sample App

We need something realistic — an Express API with a health endpoint and a Redis-backed counter.

```bash
mkdir k8s-node-demo && cd k8s-node-demo
npm init -y
npm install express ioredis
```

```javascript
// src/index.js
const express = require('express');
const Redis = require('ioredis');

const app = express();
const port = process.env.PORT || 3000;

const redis = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD || undefined,
  retryStrategy: (times) => Math.min(times * 50, 2000),
});

// Health check endpoints (required for Kubernetes probes)
app.get('/health/live', (req, res) => {
  res.json({ status: 'alive', timestamp: Date.now() });
});

app.get('/health/ready', async (req, res) => {
  try {
    await redis.ping();
    res.json({ status: 'ready', redis: 'connected' });
  } catch (err) {
    res.status(503).json({ status: 'not ready', redis: 'disconnected' });
  }
});

app.get('/count', async (req, res) => {
  const count = await redis.incr('visit_count');
  res.json({ count });
});

app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});

// Graceful shutdown — critical for Kubernetes rolling updates
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully...');
  await redis.quit();
  process.exit(0);
});
```

```dockerfile
# Dockerfile
FROM node:20-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package*.json ./
RUN npm ci --only=production

FROM base AS runner
COPY --from=deps /app/node_modules ./node_modules
COPY src ./src
USER node
EXPOSE 3000
CMD ["node", "src/index.js"]
```

```bash
# Build and push to registry
docker build -t your-registry/k8s-node-demo:v1.0.0 .
docker push your-registry/k8s-node-demo:v1.0.0

# For minikube, load directly:
minikube image load your-registry/k8s-node-demo:v1.0.0
```

---

## Core Concepts Before We Dive In

| Concept | What it is | Node.js analogy |
|---------|------------|-----------------|
| **Pod** | One or more containers, shared network | A single `node index.js` process |
| **Deployment** | Manages N replicas of a Pod | PM2 cluster mode |
| **Service** | Stable network endpoint to Pods | Nginx upstream |
| **Ingress** | HTTP routing layer | Express Router / API Gateway |
| **ConfigMap** | Non-secret config values | `.env` file |
| **Secret** | Encrypted sensitive values | `.env` with vault |
| **HPA** | Horizontal Pod Autoscaler | PM2 auto-fork on load |

---

## Step 1: Namespace — Keep Things Organized

Every production app should live in its own namespace:

```yaml
# k8s/namespace.yaml
apiVersion: v1
kind: Namespace
metadata:
  name: node-demo
  labels:
    app.kubernetes.io/managed-by: kubectl
```

```bash
kubectl apply -f k8s/namespace.yaml
kubectl config set-context --current --namespace=node-demo
```

---

## Step 2: Secrets — Do This Before Anything Else

Never put secrets in ConfigMaps or environment variables baked into Docker images. Use Kubernetes Secrets:

```bash
# Create secret imperatively (better for CI/CD pipelines)
kubectl create secret generic redis-credentials \
  --from-literal=password=your-strong-redis-password \
  --namespace=node-demo

# Or declaratively (store in git with sealed-secrets or SOPS)
```

```yaml
# k8s/secrets.yaml — DO NOT commit plain secrets to git
# Use Sealed Secrets: https://github.com/bitnami-labs/sealed-secrets
apiVersion: v1
kind: Secret
metadata:
  name: redis-credentials
  namespace: node-demo
type: Opaque
stringData:
  password: "your-strong-redis-password"
```

For production, use **Sealed Secrets** or **External Secrets Operator** to store encrypted secrets in git:

```bash
# Install sealed-secrets controller
helm install sealed-secrets \
  sealed-secrets/sealed-secrets \
  --namespace kube-system

# Encrypt a secret
kubeseal --format yaml < k8s/secrets.yaml > k8s/sealed-secrets.yaml
git add k8s/sealed-secrets.yaml  # Safe to commit
```

---

## Step 3: Deployment — The Heart of It All

```yaml
# k8s/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: node-demo
  namespace: node-demo
  labels:
    app: node-demo
    version: v1.0.0
spec:
  replicas: 3

  # Zero-downtime rolling update strategy
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1        # One extra pod during update
      maxUnavailable: 0  # Never kill a pod before new one is ready

  selector:
    matchLabels:
      app: node-demo

  template:
    metadata:
      labels:
        app: node-demo
        version: v1.0.0
    spec:
      # Terminate gracefully — must match your app's shutdown time
      terminationGracePeriodSeconds: 30

      containers:
        - name: node-demo
          image: your-registry/k8s-node-demo:v1.0.0
          imagePullPolicy: Always
          ports:
            - containerPort: 3000

          env:
            - name: PORT
              value: "3000"
            - name: NODE_ENV
              value: "production"
            - name: REDIS_HOST
              value: "redis-service"
            - name: REDIS_PORT
              value: "6379"
            - name: REDIS_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: redis-credentials
                  key: password

          # Resource limits — always set these
          resources:
            requests:
              cpu: "100m"      # 0.1 CPU
              memory: "128Mi"
            limits:
              cpu: "500m"      # 0.5 CPU
              memory: "256Mi"

          # Liveness probe: restart if the app hangs
          livenessProbe:
            httpGet:
              path: /health/live
              port: 3000
            initialDelaySeconds: 10
            periodSeconds: 10
            failureThreshold: 3

          # Readiness probe: only send traffic when truly ready
          readinessProbe:
            httpGet:
              path: /health/ready
              port: 3000
            initialDelaySeconds: 5
            periodSeconds: 5
            failureThreshold: 3

          # Startup probe: give slow-starting apps extra time
          startupProbe:
            httpGet:
              path: /health/live
              port: 3000
            failureThreshold: 30
            periodSeconds: 2

      # Spread pods across nodes for resilience
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: kubernetes.io/hostname
          whenUnsatisfiable: DoNotSchedule
          labelSelector:
            matchLabels:
              app: node-demo
```

The three probes serve distinct purposes:
- **livenessProbe**: "Is this container alive?" — fails → container restarted
- **readinessProbe**: "Is this container ready to receive traffic?" — fails → removed from Service endpoints
- **startupProbe**: Prevents the liveness probe from killing a slow-starting container during initial boot

---

## Step 4: Services — Stable Network Endpoints

```yaml
# k8s/service.yaml
apiVersion: v1
kind: Service
metadata:
  name: node-demo-service
  namespace: node-demo
spec:
  selector:
    app: node-demo
  ports:
    - protocol: TCP
      port: 80
      targetPort: 3000
  type: ClusterIP  # Internal only — Ingress handles external traffic
```

For Redis, a headless service pointing to a StatefulSet:

```yaml
# k8s/redis.yaml
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: redis
  namespace: node-demo
spec:
  serviceName: redis-service
  replicas: 1
  selector:
    matchLabels:
      app: redis
  template:
    metadata:
      labels:
        app: redis
    spec:
      containers:
        - name: redis
          image: redis:7-alpine
          command:
            - redis-server
            - --requirepass
            - $(REDIS_PASSWORD)
          env:
            - name: REDIS_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: redis-credentials
                  key: password
          ports:
            - containerPort: 6379
          volumeMounts:
            - name: redis-data
              mountPath: /data
          resources:
            requests:
              cpu: "100m"
              memory: "128Mi"
            limits:
              cpu: "200m"
              memory: "256Mi"
  volumeClaimTemplates:
    - metadata:
        name: redis-data
      spec:
        accessModes: ["ReadWriteOnce"]
        resources:
          requests:
            storage: 5Gi
---
apiVersion: v1
kind: Service
metadata:
  name: redis-service
  namespace: node-demo
spec:
  selector:
    app: redis
  ports:
    - port: 6379
      targetPort: 6379
  clusterIP: None  # Headless service for StatefulSet
```

---

## Step 5: Ingress — HTTP Routing and TLS

Install NGINX Ingress Controller:

```bash
# Minikube
minikube addons enable ingress

# Production (Helm)
helm upgrade --install ingress-nginx ingress-nginx/ingress-nginx \
  --namespace ingress-nginx \
  --create-namespace \
  --set controller.replicaCount=2
```

```yaml
# k8s/ingress.yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: node-demo-ingress
  namespace: node-demo
  annotations:
    nginx.ingress.kubernetes.io/rewrite-target: /
    nginx.ingress.kubernetes.io/rate-limit: "100"
    nginx.ingress.kubernetes.io/rate-limit-window: "1m"
    # TLS termination with cert-manager
    cert-manager.io/cluster-issuer: letsencrypt-prod
spec:
  ingressClassName: nginx
  tls:
    - hosts:
        - api.yourdomain.com
      secretName: node-demo-tls
  rules:
    - host: api.yourdomain.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: node-demo-service
                port:
                  number: 80
```

Set up cert-manager for automatic TLS:

```bash
helm install cert-manager jetstack/cert-manager \
  --namespace cert-manager \
  --create-namespace \
  --set installCRDs=true
```

```yaml
# k8s/cluster-issuer.yaml
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-prod
spec:
  acme:
    email: you@yourdomain.com
    server: https://acme-v02.api.letsencrypt.org/directory
    privateKeySecretRef:
      name: letsencrypt-prod-key
    solvers:
      - http01:
          ingress:
            class: nginx
```

---

## Step 6: Horizontal Pod Autoscaler

HPA scales your Deployment based on CPU, memory, or custom metrics:

```yaml
# k8s/hpa.yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: node-demo-hpa
  namespace: node-demo
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: node-demo
  minReplicas: 3
  maxReplicas: 20
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70  # Scale up when CPU > 70%
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 80
  behavior:
    scaleUp:
      stabilizationWindowSeconds: 60
      policies:
        - type: Pods
          value: 4
          periodSeconds: 60
    scaleDown:
      stabilizationWindowSeconds: 300  # Wait 5 min before scaling down
      policies:
        - type: Percent
          value: 25
          periodSeconds: 60
```

Install Metrics Server (required for HPA):

```bash
# Minikube
minikube addons enable metrics-server

# Production
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml
```

Test autoscaling under load:

```bash
# Generate load with hey
hey -n 100000 -c 200 http://api.yourdomain.com/count

# Watch HPA react in real time
kubectl get hpa node-demo-hpa --watch -n node-demo
```

---

## Step 7: ConfigMap — Non-Secret Configuration

```yaml
# k8s/configmap.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: node-demo-config
  namespace: node-demo
data:
  NODE_ENV: "production"
  LOG_LEVEL: "info"
  PORT: "3000"
  ALLOWED_ORIGINS: "https://yourdomain.com,https://app.yourdomain.com"
```

Reference it in the Deployment:

```yaml
envFrom:
  - configMapRef:
      name: node-demo-config
```

---

## Step 8: Deploying Updates — Zero Downtime

Update your image tag and apply:

```bash
# Update image in deployment
kubectl set image deployment/node-demo \
  node-demo=your-registry/k8s-node-demo:v1.1.0 \
  -n node-demo

# Watch rollout
kubectl rollout status deployment/node-demo -n node-demo

# Rollback if something goes wrong
kubectl rollout undo deployment/node-demo -n node-demo

# View rollout history
kubectl rollout history deployment/node-demo -n node-demo
```

---

## Step 9: Putting It All Together — Apply Order

```bash
# Apply in correct dependency order
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/sealed-secrets.yaml  # or secrets.yaml locally
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/redis.yaml
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/service.yaml
kubectl apply -f k8s/ingress.yaml
kubectl apply -f k8s/hpa.yaml

# Verify everything is running
kubectl get all -n node-demo
kubectl describe deployment node-demo -n node-demo
kubectl logs -l app=node-demo -n node-demo --tail=50
```

Or use Kustomize for cleaner management:

```yaml
# k8s/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: node-demo
resources:
  - namespace.yaml
  - configmap.yaml
  - redis.yaml
  - deployment.yaml
  - service.yaml
  - ingress.yaml
  - hpa.yaml
```

```bash
kubectl apply -k k8s/
```

---

## Production Checklist

Before going live, verify:

- [ ] `terminationGracePeriodSeconds` >= your app's shutdown time
- [ ] `SIGTERM` handler implemented in Node.js
- [ ] `readinessProbe` checks actual dependencies (DB, cache)
- [ ] `resources.requests` and `resources.limits` set on every container
- [ ] Secrets use Sealed Secrets or External Secrets — never plain base64
- [ ] HPA `minReplicas` >= 2 for HA
- [ ] `topologySpreadConstraints` distributes pods across nodes
- [ ] Rolling update strategy has `maxUnavailable: 0`
- [ ] Ingress has rate limiting annotations
- [ ] TLS configured via cert-manager

---

## Debugging Tips

```bash
# Describe pod for events/errors
kubectl describe pod <pod-name> -n node-demo

# Stream logs from all replicas
kubectl logs -l app=node-demo -n node-demo -f

# Exec into a running container
kubectl exec -it <pod-name> -n node-demo -- sh

# Port-forward for local debugging
kubectl port-forward svc/node-demo-service 8080:80 -n node-demo

# Check HPA decisions
kubectl describe hpa node-demo-hpa -n node-demo

# View resource usage
kubectl top pods -n node-demo
```

---

## Conclusion

You now have a production-grade Node.js application on Kubernetes with:

- **Zero-downtime deployments** via rolling update strategy and proper probes
- **Automatic TLS** via cert-manager + Let's Encrypt
- **Autoscaling** that handles traffic spikes and scales back down to save costs
- **Secret management** that never exposes credentials in plain text
- **Graceful shutdown** that prevents dropped requests during deploys

The patterns here — health probes, SIGTERM handling, resource limits, HPA — aren't Kubernetes-specific niceties. They're production requirements. Your app without them is a ticking time bomb.

Next steps: explore **Helm** for packaging your manifests, **ArgoCD** for GitOps deployments, and **Prometheus + Grafana** for observability.

---

*Wilson Xu is a software engineer specializing in Node.js infrastructure and developer tooling. He writes about building production-ready systems.*
