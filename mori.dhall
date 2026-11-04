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
    , dependencies = [ "shinzui/kansoku" ]
    , dependencyRefs =
      [ Schema.MoriRef::{ namespace = "shinzui", name = "kansoku" } ]
    }
