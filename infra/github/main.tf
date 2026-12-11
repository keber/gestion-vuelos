terraform {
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

variable "ci_check" {
  description = "Exact GitHub status check name reported on pull requests to develop, qa, and main."
  type        = string
  nullable    = false

  validation {
    condition     = trimspace(var.ci_check) != "" && trimspace(var.ci_check) == var.ci_check
    error_message = "Set ci_check to the exact status check name without leading or trailing whitespace."
  }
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
    pull_request {
      required_approving_review_count = 1
    }

    required_status_checks {
      required_check {
        context = var.ci_check
      }
    }
  }
}
