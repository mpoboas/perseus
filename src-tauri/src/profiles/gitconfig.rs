//! The part of the user's global Git configuration that can follow the active profile.
//!
//! Perseus applies profiles per command and leaves the configuration alone. A user who also commits
//! from a terminal or an editor can ask for it to be kept in step (Settings, Profiles).

use serde::{Deserialize, Serialize};

use crate::error::Result;
use crate::git::cli::Git;
use crate::profiles::Profile;

/// The settings a profile decides; `None` means "not set".
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct GitIdentity {
    pub name: Option<String>,
    pub email: Option<String>,
    pub signing_key: Option<String>,
    pub gpg_format: Option<String>,
    pub gpg_sign: Option<String>,
}

impl GitIdentity {
    pub fn read(git: &Git) -> Self {
        let get = |key: &str| {
            git.output(["config", "--global", "--get", key])
                .ok()
                .map(|o| String::from_utf8_lossy(&o).trim().to_string())
                .filter(|s| !s.is_empty())
        };
        Self {
            name: get("user.name"),
            email: get("user.email"),
            signing_key: get("user.signingkey"),
            gpg_format: get("gpg.format"),
            gpg_sign: get("commit.gpgsign"),
        }
    }

    /// `self` as it was before, with the profile's identity over it. Signing is the profile's choice
    /// as a whole: the key of one identity must not sign as another.
    pub fn with_profile(&self, p: &Profile) -> Self {
        let signs = p.signing_format.is_some() && p.signing_key.is_some();
        Self {
            name: Some(p.user_name.clone()),
            email: Some(p.user_email.clone()),
            signing_key: p.signing_key.clone().filter(|_| signs),
            gpg_format: p
                .signing_format
                .as_deref()
                .filter(|f| signs && *f == "ssh")
                .map(str::to_string),
            gpg_sign: signs.then(|| "true".to_string()),
        }
    }

    pub fn write(&self, git: &Git) -> Result<()> {
        let now = Self::read(git);
        for (key, old, new) in [
            ("user.name", &now.name, &self.name),
            ("user.email", &now.email, &self.email),
            ("user.signingkey", &now.signing_key, &self.signing_key),
            ("gpg.format", &now.gpg_format, &self.gpg_format),
            ("commit.gpgsign", &now.gpg_sign, &self.gpg_sign),
        ] {
            if old == new {
                continue;
            }
            match new {
                Some(v) => git.output(["config", "--global", "--replace-all", key, v])?,
                None => git.output(["config", "--global", "--unset-all", key])?,
            };
        }
        Ok(())
    }
}
