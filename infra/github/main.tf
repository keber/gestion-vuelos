terraform {
  cloud {
    organization = "proyecto-gestion-vuelos"

    workspaces {
      name = "gestion-vuelos-github"
    }
  }

  required_version = ">= 1.5, < 2.0"

  required_providers {
    github = {
      source  = "integrations/github"
      version = "~> 6.13.0"
    }
  }
}

provider "github" {
  owner = "keber"
}

locals {
  repository = "gestion-vuelos"
}

data "github_branch" "main" {
  repository = local.repository
  branch     = "main"
}

resource "github_branch" "promotion" {
  for_each = toset(["develop", "qa"])

  repository    = local.repository
  branch        = each.key
  source_branch = data.github_branch.main.branch

  lifecycle {
    prevent_destroy = true
  }
}

resource "github_repository_ruleset" "pull_request_checks" {
  repository  = local.repository
  name        = "Pull request review and CI"
  target      = "branch"
  enforcement = "active"

  conditions {
    ref_name {
      include = concat(
        [data.github_branch.main.ref],
        [for branch in github_branch.promotion : "refs/heads/${branch.branch}"],
      )
      exclude = []
    }
  }

  rules {
    # Impide que GitHub borre develop y qa al integrar sus PR de promoción.
    deletion = true

    pull_request {
      required_approving_review_count = 0
    }

    required_status_checks {
      # Nombres de los jobs de ci.yml. Uno que no exista bloquea todos los PR.
      dynamic "required_check" {
        for_each = toset([
          "API tests",
          "Backend validation",
          "Frontend validation",
          "QA smoke",
          "Terraform validation",
        ])
        content {
          context        = required_check.value
          integration_id = 15368 # GitHub Actions
        }
      }
    }
  }
}

resource "github_repository_ruleset" "promotion_source" {
  for_each = toset(["qa", "main"])

  repository  = local.repository
  name        = "Promotion source to ${each.key}"
  target      = "branch"
  enforcement = "active"

  conditions {
    ref_name {
      include = ["refs/heads/${each.key}"]
      exclude = []
    }
  }

  rules {
    required_status_checks {
      required_check {
        context        = "Promotion source to ${each.key}"
        integration_id = 15368 # GitHub Actions
      }
    }
  }
}

# Entornos de .github/workflows/deploy.yml. Cada uno acepta solo su rama, así que
# otra rama no puede leer su clave SSH. Los secretos se cargan a mano en GitHub.
locals {
  environments = {
    dev  = "develop"
    qa   = "qa"
    prod = "main"
  }
}

data "github_user" "owner" {
  username = "keber"
}

resource "github_repository_environment" "deploy" {
  for_each = local.environments

  repository        = local.repository
  environment       = each.key
  can_admins_bypass = false

  # Producción espera la aprobación manual del responsable.
  dynamic "reviewers" {
    for_each = each.key == "prod" ? [data.github_user.owner.id] : []
    content {
      users = [reviewers.value]
    }
  }

  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }
}

resource "github_repository_environment_deployment_policy" "deploy" {
  for_each = local.environments

  repository     = local.repository
  environment    = github_repository_environment.deploy[each.key].environment
  branch_pattern = each.value
}
