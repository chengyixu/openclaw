# Terraform for Developers: Provision Cloud Infrastructure with Code

**Target:** Draft.dev / Honeybadger | **Words:** ~3,000 | **Category:** Infrastructure / IaC

---

## Introduction

You've mastered your application code. But your infrastructure — the VPCs, databases, load balancers, and IAM roles that keep everything running — lives in a tangle of console clicks, shell scripts, and tribal knowledge. When a colleague asks "how do we recreate the staging environment?", nobody knows the full answer.

Terraform fixes this. It's the tool that lets you describe your entire infrastructure in code, version it in git, review it in PRs, and apply it the same way you deploy application updates. This guide gets Node.js developers up to speed on Terraform's core concepts, walks through real AWS infrastructure, covers state management, builds reusable modules, and integrates Terraform into a CI/CD pipeline.

---

## Why Terraform Over AWS CDK, Pulumi, or CloudFormation?

| Tool | Language | Cloud Support | State | Best for |
|------|----------|---------------|-------|----------|
| **Terraform** | HCL | All clouds + 1,800 providers | Remote state | Multi-cloud, industry standard |
| **AWS CDK** | TypeScript/Python | AWS only | CloudFormation stacks | AWS-only teams |
| **Pulumi** | TypeScript/Python | All clouds | Pulumi Cloud | Devs who hate HCL |
| **CloudFormation** | JSON/YAML | AWS only | Built-in | Legacy AWS teams |

Terraform wins on provider breadth and ecosystem maturity. 1,800+ providers cover AWS, GCP, Azure, GitHub, Cloudflare, Datadog, PagerDuty — anything with an API. The HCL syntax is simple enough to learn in a day.

---

## Installation and Setup

```bash
# macOS
brew install terraform

# Verify
terraform version
# Terraform v1.7.x

# Configure AWS credentials (use IAM roles in CI/CD)
aws configure
# AWS Access Key ID: ...
# AWS Secret Access Key: ...
# Default region: us-east-1
```

For local development, never use root credentials. Create an IAM user with minimum required permissions and use AWS profiles:

```bash
# ~/.aws/credentials
[dev]
aws_access_key_id = AKIA...
aws_secret_access_key = ...

[prod]
aws_access_key_id = AKIA...
aws_secret_access_key = ...

# Use a profile
export AWS_PROFILE=dev
```

---

## Core Concepts

Terraform operates on a simple mental model:

1. **Write** — describe desired infrastructure state in `.tf` files
2. **Plan** — Terraform shows a diff of what will change
3. **Apply** — Terraform makes API calls to converge actual state to desired state

Everything is declarative. You don't say "create this EC2 instance" — you say "an EC2 instance with these properties should exist" and Terraform figures out the API calls.

```
terraform init     → Download providers
terraform plan     → Preview changes (safe, read-only)
terraform apply    → Apply changes
terraform destroy  → Delete everything
```

---

## Your First Configuration

Create a project:

```bash
mkdir infra && cd infra
touch main.tf variables.tf outputs.tf providers.tf
```

```hcl
# providers.tf
terraform {
  required_version = ">= 1.6"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.0"
    }
  }

  # Remote state — essential for teams (more on this later)
  backend "s3" {
    bucket         = "my-terraform-state-bucket"
    key            = "infra/terraform.tfstate"
    region         = "us-east-1"
    encrypt        = true
    dynamodb_table = "terraform-state-lock"
  }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Project     = var.project_name
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}
```

```hcl
# variables.tf
variable "aws_region" {
  description = "AWS region for all resources"
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Project name used for resource naming and tagging"
  type        = string
}

variable "environment" {
  description = "Environment name (dev, staging, prod)"
  type        = string
  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "Environment must be dev, staging, or prod."
  }
}

variable "node_instance_type" {
  description = "EC2 instance type for Node.js app servers"
  type        = string
  default     = "t3.small"
}

variable "db_password" {
  description = "RDS master password"
  type        = string
  sensitive   = true  # Never printed in logs or plan output
}
```

---

## Real Infrastructure: Node.js App on AWS

Let's provision a production-ready setup: VPC, EC2 instances behind a load balancer, RDS Postgres, and an S3 bucket for assets.

```hcl
# main.tf — VPC and Networking

# Fetch available AZs automatically
data "aws_availability_zones" "available" {
  state = "available"
}

# VPC
resource "aws_vpc" "main" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = {
    Name = "${var.project_name}-${var.environment}-vpc"
  }
}

# Public subnets (load balancer lives here)
resource "aws_subnet" "public" {
  count             = 2
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.${count.index}.0/24"
  availability_zone = data.aws_availability_zones.available.names[count.index]

  map_public_ip_on_launch = true

  tags = {
    Name = "${var.project_name}-${var.environment}-public-${count.index + 1}"
    Tier = "public"
  }
}

# Private subnets (app servers and databases live here)
resource "aws_subnet" "private" {
  count             = 2
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.${count.index + 10}.0/24"
  availability_zone = data.aws_availability_zones.available.names[count.index]

  tags = {
    Name = "${var.project_name}-${var.environment}-private-${count.index + 1}"
    Tier = "private"
  }
}

# Internet Gateway
resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id
}

# Route table for public subnets
resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }
}

resource "aws_route_table_association" "public" {
  count          = length(aws_subnet.public)
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}
```

```hcl
# main.tf — Security Groups

resource "aws_security_group" "alb" {
  name        = "${var.project_name}-${var.environment}-alb"
  description = "Allow HTTP/HTTPS inbound"
  vpc_id      = aws_vpc.main.id

  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "app" {
  name        = "${var.project_name}-${var.environment}-app"
  description = "Allow traffic from ALB only"
  vpc_id      = aws_vpc.main.id

  ingress {
    from_port       = 3000
    to_port         = 3000
    protocol        = "tcp"
    security_groups = [aws_security_group.alb.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "rds" {
  name        = "${var.project_name}-${var.environment}-rds"
  description = "Allow Postgres from app servers only"
  vpc_id      = aws_vpc.main.id

  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.app.id]
  }
}
```

```hcl
# main.tf — Application Load Balancer

resource "aws_lb" "main" {
  name               = "${var.project_name}-${var.environment}"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [aws_security_group.alb.id]
  subnets            = aws_subnet.public[*].id

  enable_deletion_protection = var.environment == "prod"
}

resource "aws_lb_target_group" "app" {
  name     = "${var.project_name}-${var.environment}-app"
  port     = 3000
  protocol = "HTTP"
  vpc_id   = aws_vpc.main.id

  health_check {
    path                = "/health"
    healthy_threshold   = 2
    unhealthy_threshold = 3
    timeout             = 5
    interval            = 30
  }
}

resource "aws_lb_listener" "https" {
  load_balancer_arn = aws_lb.main.arn
  port              = "443"
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"
  certificate_arn   = aws_acm_certificate.main.arn

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.app.arn
  }
}

resource "aws_lb_listener" "http_redirect" {
  load_balancer_arn = aws_lb.main.arn
  port              = "80"
  protocol          = "HTTP"

  default_action {
    type = "redirect"
    redirect {
      port        = "443"
      protocol    = "HTTPS"
      status_code = "HTTP_301"
    }
  }
}
```

```hcl
# main.tf — RDS Postgres

resource "aws_db_subnet_group" "main" {
  name       = "${var.project_name}-${var.environment}"
  subnet_ids = aws_subnet.private[*].id
}

resource "aws_db_instance" "postgres" {
  identifier = "${var.project_name}-${var.environment}"

  engine         = "postgres"
  engine_version = "16.1"
  instance_class = var.environment == "prod" ? "db.t3.medium" : "db.t3.micro"

  allocated_storage     = 20
  max_allocated_storage = 100  # Enable storage autoscaling
  storage_encrypted     = true

  db_name  = replace(var.project_name, "-", "_")
  username = "postgres"
  password = var.db_password

  db_subnet_group_name   = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.rds.id]

  backup_retention_period = var.environment == "prod" ? 7 : 1
  deletion_protection     = var.environment == "prod"
  skip_final_snapshot     = var.environment != "prod"

  final_snapshot_identifier = var.environment == "prod" ? "${var.project_name}-${var.environment}-final" : null

  tags = {
    Name = "${var.project_name}-${var.environment}-postgres"
  }
}
```

---

## State Management — The Most Important Concept

Terraform tracks what it has created in a **state file**. This is the source of truth mapping your HCL configuration to real cloud resources.

**Never use local state for team projects.** Use S3 with DynamoDB locking:

```hcl
# First, create the state bucket (do this once, manually or with a bootstrap script)
resource "aws_s3_bucket" "terraform_state" {
  bucket = "my-company-terraform-state-${random_id.state.hex}"

  lifecycle {
    prevent_destroy = true  # Never accidentally delete state
  }
}

resource "aws_s3_bucket_versioning" "terraform_state" {
  bucket = aws_s3_bucket.terraform_state.id
  versioning_configuration {
    status = "Enabled"  # Lets you roll back state if something goes wrong
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "terraform_state" {
  bucket = aws_s3_bucket.terraform_state.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_dynamodb_table" "terraform_lock" {
  name         = "terraform-state-lock"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "LockID"

  attribute {
    name = "LockID"
    type = "S"
  }
}
```

State management commands:

```bash
# List all resources in state
terraform state list

# Inspect a specific resource
terraform state show aws_db_instance.postgres

# Move a resource (rename without recreating)
terraform state mv aws_instance.app aws_instance.node_app

# Remove from state without deleting (when importing existing resources)
terraform state rm aws_s3_bucket.old

# Import existing resource into state
terraform import aws_s3_bucket.assets my-existing-bucket-name
```

---

## Modules — Reusable Infrastructure Components

Modules are Terraform's equivalent of functions. Build once, use across environments:

```bash
mkdir -p modules/nodejs-app
```

```hcl
# modules/nodejs-app/main.tf
variable "project_name" { type = string }
variable "environment"  { type = string }
variable "vpc_id"       { type = string }
variable "subnet_ids"   { type = list(string) }
variable "instance_type" {
  type    = string
  default = "t3.small"
}

# Launch Template for EC2 Auto Scaling
resource "aws_launch_template" "app" {
  name_prefix   = "${var.project_name}-${var.environment}-"
  image_id      = data.aws_ami.amazon_linux.id
  instance_type = var.instance_type

  user_data = base64encode(templatefile("${path.module}/userdata.sh.tpl", {
    project_name = var.project_name
    environment  = var.environment
  }))

  vpc_security_group_ids = [aws_security_group.app.id]

  iam_instance_profile {
    name = aws_iam_instance_profile.app.name
  }

  metadata_options {
    http_tokens = "required"  # IMDSv2 only for security
  }
}

resource "aws_autoscaling_group" "app" {
  name                = "${var.project_name}-${var.environment}"
  vpc_zone_identifier = var.subnet_ids
  min_size            = var.environment == "prod" ? 2 : 1
  max_size            = var.environment == "prod" ? 10 : 3
  desired_capacity    = var.environment == "prod" ? 2 : 1

  launch_template {
    id      = aws_launch_template.app.id
    version = "$Latest"
  }

  health_check_type         = "ELB"
  health_check_grace_period = 60

  instance_refresh {
    strategy = "Rolling"
    preferences {
      min_healthy_percentage = 75
    }
  }
}

output "asg_name" {
  value = aws_autoscaling_group.app.name
}
```

Use the module:

```hcl
# main.tf
module "nodejs_app" {
  source = "./modules/nodejs-app"

  project_name  = var.project_name
  environment   = var.environment
  vpc_id        = aws_vpc.main.id
  subnet_ids    = aws_subnet.private[*].id
  instance_type = var.node_instance_type
}

# Or from Terraform Registry
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "5.5.0"

  name = "${var.project_name}-${var.environment}"
  cidr = "10.0.0.0/16"

  azs             = data.aws_availability_zones.available.names
  private_subnets = ["10.0.1.0/24", "10.0.2.0/24"]
  public_subnets  = ["10.0.101.0/24", "10.0.102.0/24"]

  enable_nat_gateway = true
}
```

---

## Outputs

```hcl
# outputs.tf
output "alb_dns_name" {
  description = "DNS name of the Application Load Balancer"
  value       = aws_lb.main.dns_name
}

output "rds_endpoint" {
  description = "RDS connection endpoint"
  value       = aws_db_instance.postgres.endpoint
  sensitive   = true  # Masked in terminal output
}

output "vpc_id" {
  value = aws_vpc.main.id
}
```

```bash
# After apply, get outputs
terraform output
terraform output -json | jq '.rds_endpoint.value'
```

---

## CI/CD Integration with GitHub Actions

Automate Terraform in your pipeline:

```yaml
# .github/workflows/terraform.yml
name: Terraform

on:
  push:
    branches: [main]
    paths: ['infra/**']
  pull_request:
    paths: ['infra/**']

jobs:
  terraform-plan:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: ./infra

    permissions:
      contents: read
      pull-requests: write  # To post plan as PR comment
      id-token: write       # For OIDC auth with AWS

    steps:
      - uses: actions/checkout@v4

      # Use OIDC instead of long-lived access keys
      - name: Configure AWS credentials
        uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: arn:aws:iam::123456789:role/GitHubActionsRole
          aws-region: us-east-1

      - uses: hashicorp/setup-terraform@v3
        with:
          terraform_version: 1.7.0

      - name: Terraform Init
        run: terraform init

      - name: Terraform Validate
        run: terraform validate

      - name: Terraform Plan
        id: plan
        run: terraform plan -no-color -out=tfplan
        env:
          TF_VAR_db_password: ${{ secrets.TF_DB_PASSWORD }}
          TF_VAR_project_name: my-app
          TF_VAR_environment: staging

      - name: Post plan to PR
        uses: actions/github-script@v7
        if: github.event_name == 'pull_request'
        with:
          script: |
            const output = `#### Terraform Plan 📋
            \`\`\`
            ${{ steps.plan.outputs.stdout }}
            \`\`\``;
            github.rest.issues.createComment({
              issue_number: context.issue.number,
              owner: context.repo.owner,
              repo: context.repo.repo,
              body: output
            });

  terraform-apply:
    runs-on: ubuntu-latest
    needs: terraform-plan
    if: github.ref == 'refs/heads/main' && github.event_name == 'push'
    defaults:
      run:
        working-directory: ./infra
    environment: staging  # Requires manual approval for prod

    permissions:
      contents: read
      id-token: write

    steps:
      - uses: actions/checkout@v4
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: arn:aws:iam::123456789:role/GitHubActionsRole
          aws-region: us-east-1
      - uses: hashicorp/setup-terraform@v3
        with:
          terraform_version: 1.7.0
      - run: terraform init
      - run: terraform apply -auto-approve
        env:
          TF_VAR_db_password: ${{ secrets.TF_DB_PASSWORD }}
          TF_VAR_project_name: my-app
          TF_VAR_environment: staging
```

The OIDC approach (`id-token: write` + `configure-aws-credentials`) is far more secure than storing `AWS_ACCESS_KEY_ID` as a secret. GitHub generates short-lived credentials for each workflow run.

---

## Workspace Strategy — Dev/Staging/Prod

Use Terraform workspaces to manage multiple environments from one codebase:

```bash
# Create workspaces
terraform workspace new dev
terraform workspace new staging
terraform workspace new prod

# Switch between them
terraform workspace select staging

# Reference in config
resource "aws_db_instance" "postgres" {
  instance_class = terraform.workspace == "prod" ? "db.t3.medium" : "db.t3.micro"
  # ...
}
```

Or use separate state files with variable files:

```bash
# environments/
#   dev.tfvars
#   staging.tfvars
#   prod.tfvars

terraform apply -var-file=environments/staging.tfvars
```

---

## Common Gotchas

**Resources in the wrong order**: Use `depends_on` when Terraform can't detect the dependency automatically:

```hcl
resource "aws_iam_role_policy_attachment" "app" {
  role       = aws_iam_role.app.name
  policy_arn = aws_iam_policy.app.arn
  depends_on = [aws_iam_role.app]
}
```

**Destroying production databases**: Use `lifecycle` blocks:

```hcl
resource "aws_db_instance" "postgres" {
  lifecycle {
    prevent_destroy = true              # Refuse terraform destroy
    ignore_changes  = [password]        # Don't update password via Terraform
  }
}
```

**State drift**: When someone manually changes a resource in the console:

```bash
# Refresh state to match reality
terraform refresh

# Then plan to see the drift
terraform plan
```

---

## Conclusion

You now have the foundation to manage production cloud infrastructure with Terraform:

- **Variables and validation** enforce correct inputs across environments
- **Remote state with locking** makes team collaboration safe
- **Modules** let you build reusable infrastructure components
- **CI/CD integration** automates planning, review, and application
- **Lifecycle rules** protect critical resources from accidental deletion

Terraform's learning curve is mostly about HCL syntax and understanding state. Once those click, you'll wonder how you ever managed cloud infrastructure any other way. Every change is tracked, every environment is reproducible, and every incident's "what changed?" question has an answer: `git log infra/`.

Next steps: explore **Terragrunt** for DRY multi-account setups, **tfsec** for security scanning, and the **Terraform CDK** if you really want TypeScript instead of HCL.

---

*Wilson Xu is a software engineer specializing in Node.js, cloud infrastructure, and developer productivity tooling.*
