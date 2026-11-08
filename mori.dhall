let Schema =
      https://raw.githubusercontent.com/shinzui/mori-schema/3522f4a51181d73c9c90fc27a7c0838bd29ae95f/package.dhall
        sha256:dcb19e2312e790bad14e622cc98a1281cd2298c5b564a2f0d0534d3c718d8803

in  Schema.Project::{
    , project = Schema.ProjectIdentity::{
      , name = "kansoku-ui"
      , namespace = "shinzui"
      , stableId = Some "project_01m6kf2k1ee4zvtn6dewxzqrpy"
      , type = Schema.PackageType.Application
      , language = Schema.Language.TypeScript
      , lifecycle = Schema.Lifecycle.Experimental
      , description = Some "Web user interface for the Kansoku analytics service"
      , domains = [ "Analytics", "Frontend" ]
      , owners = [ "shinzui" ]
      }
    , repos =
      [ Schema.Repo::{ name = "kansoku-ui", github = Some "shinzui/kansoku-ui" } ]
    , packages =
      [ Schema.Package::{
        , name = "@kansoku-ui/web"
        , type = Schema.PackageType.Application
        , language = Schema.Language.TypeScript
        , path = Some "apps/web"
        , runtime = { deployable = True, exposesApi = False }
        , description = Some "TanStack Start application and the only caller of the kansoku API"
        }
      , Schema.Package::{
        , name = "@kansoku-ui/ui"
        , type = Schema.PackageType.Library
        , language = Schema.Language.TypeScript
        , path = Some "packages/ui"
        , description = Some "shadcn/ui components on the React Aria base, Paper Mono, and theme tokens"
        }
      , Schema.Package::{
        , name = "@kansoku-ui/api"
        , type = Schema.PackageType.Library
        , language = Schema.Language.TypeScript
        , path = Some "packages/api"
        , description = Some "Kansoku wire schemas, typed client, query model, and connection registry"
        }
      , Schema.Package::{
        , name = "@kansoku-ui/charts"
        , type = Schema.PackageType.Library
        , language = Schema.Language.TypeScript
        , path = Some "packages/charts"
        , description = Some "Charts from kansoku metric results on TanStack Charts"
        }
      , Schema.Package::{
        , name = "@kansoku-ui/testing"
        , type = Schema.PackageType.Library
        , language = Schema.Language.TypeScript
        , path = Some "packages/testing"
        , description = Some "Fake kansoku server and recorded fixtures"
        }
      ]
    , okfBundles =
      [ Schema.OkfBundle::{
        , name = "adrs"
        , path = "docs/adr"
        , okfVersion = "0.2"
        , profile = Some "docs/adr/profile.dhall"
        , description = Some "Durable architecture decisions for the kansoku analytics UI"
        }
      , Schema.OkfBundle::{
        , name = "friction-log"
        , path = "docs/friction-log"
        , okfVersion = "0.2"
        , profile = Some "docs/friction-log/profile.dhall"
        , description = Some "Friction met while implementing plans, before triage into bug reports and requests"
        }
      , Schema.OkfBundle::{
        , name = "bug-reports"
        , path = "docs/bug-reports"
        , okfVersion = "0.2"
        , profile = Some "docs/bug-reports/profile.dhall"
        , description = Some "Defects in behavior kansoku-ui already provides, with stable BUG handles and reproductions"
        }
      , Schema.OkfBundle::{
        , name = "improvement-requests"
        , path = "docs/improvement-requests"
        , okfVersion = "0.2"
        , profile = Some "docs/improvement-requests/profile.dhall"
        , description = Some "Proposed improvements with stable IR handles and verifiable acceptance criteria"
        }
      ]
    , dependencies = [ "shinzui/kansoku" ]
    , dependencyRefs =
      [ Schema.MoriRef::{ namespace = "shinzui", name = "kansoku" } ]
    }
