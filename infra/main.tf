# Where the admin app lives: a private S3 bucket behind CloudFront, on CloudFront's own https name
# (d<id>.cloudfront.net). No domain or certificate of our own, nothing to set at the DNS host.
# Only this distribution can read the bucket (origin access control). CloudFront adds the headers
# the README lists. Nothing is cached, so a publish shows at once, and at one person's use it
# costs next to nothing.
#
#   terraform -chdir=infra init -backend-config=backend.hcl
#   terraform -chdir=infra apply
#   scripts/publish.sh "$(terraform -chdir=infra output -raw bucket)"
#
# backend.hcl (not committed, see backend.hcl.example) keeps the state in S3 under a key of its own.

terraform {
  required_version = ">= 1.10.0, < 2.0.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
  backend "s3" {}
}

variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "name" {
  description = "Prefix for the bucket and the policy names."
  type        = string
  default     = "interview-admin"
}

variable "api_base" {
  description = "The site the app reads (config.json's apiBase): the only address it may call."
  type        = string
  default     = "https://jobprepping.com"
}

provider "aws" {
  region = var.aws_region
  default_tags {
    tags = { Project = "interview", App = "admin" }
  }
}

locals {
  # The managed CachingDisabled policy, by its fixed id (the same in every account).
  caching_disabled = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad"
  csp = join("; ", [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "connect-src 'self' ${var.api_base}",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ])
}

resource "aws_s3_bucket" "app" {
  bucket_prefix = "${var.name}-"
  force_destroy = true # holds only copies of this repository's files
}

resource "aws_s3_bucket_public_access_block" "app" {
  bucket                  = aws_s3_bucket.app.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "app" {
  bucket = aws_s3_bucket.app.id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "app" {
  bucket = aws_s3_bucket.app.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_cloudfront_origin_access_control" "app" {
  name                              = "${var.name}-app"
  description                       = "The admin app's bucket, read only by its distribution"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_response_headers_policy" "app" {
  name = "${var.name}-headers"

  security_headers_config {
    content_security_policy {
      content_security_policy = local.csp
      override                = true
    }
    content_type_options {
      override = true
    }
    frame_options {
      frame_option = "DENY"
      override     = true
    }
    referrer_policy {
      referrer_policy = "no-referrer"
      override        = true
    }
    strict_transport_security {
      access_control_max_age_sec = 31536000
      include_subdomains         = false
      preload                    = false
      override                   = true
    }
  }

  custom_headers_config {
    items {
      header   = "Cross-Origin-Opener-Policy"
      value    = "same-origin"
      override = true
    }
    items {
      header   = "Permissions-Policy"
      value    = "camera=(), microphone=(), geolocation=(), payment=()"
      override = true
    }
    items {
      header   = "Cache-Control"
      value    = "no-store"
      override = true
    }
    items {
      header   = "X-Robots-Tag"
      value    = "noindex, nofollow"
      override = true
    }
  }
}

resource "aws_cloudfront_distribution" "app" {
  enabled             = true
  comment             = "JobPrepping admin app"
  default_root_object = "index.html"
  price_class         = "PriceClass_100"
  http_version        = "http2and3"
  is_ipv6_enabled     = true

  origin {
    origin_id                = "app"
    domain_name              = aws_s3_bucket.app.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.app.id
  }

  default_cache_behavior {
    target_origin_id           = "app"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    cache_policy_id            = local.caching_disabled
    response_headers_policy_id = aws_cloudfront_response_headers_policy.app.id
    compress                   = true
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}

# Only this distribution may read the files; nobody may list the bucket.
resource "aws_s3_bucket_policy" "app" {
  bucket = aws_s3_bucket.app.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "CloudFrontReadsTheApp"
      Effect    = "Allow"
      Principal = { Service = "cloudfront.amazonaws.com" }
      Action    = "s3:GetObject"
      Resource  = "${aws_s3_bucket.app.arn}/*"
      Condition = { StringEquals = { "AWS:SourceArn" = aws_cloudfront_distribution.app.arn } }
    }]
  })
  depends_on = [aws_s3_bucket_public_access_block.app]
}

output "url" {
  description = "The app's address: put it in the site's STAFF_APP_ORIGINS."
  value       = "https://${aws_cloudfront_distribution.app.domain_name}"
}

output "bucket" {
  value = aws_s3_bucket.app.bucket
}

output "distribution_id" {
  value = aws_cloudfront_distribution.app.id
}
