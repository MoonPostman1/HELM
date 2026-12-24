---
kind: upgrade-guide
description: "HELM uses new paths, environment variables and storage keys for local workbench data."
---

# HELM workbench storage

English | [中文](guide.zh.md)

## Change

The desktop workbench reads personal state from `.helm-local/data/` and project metadata from `projects/.helm/` and `projects/<name>/.helm/`. Custom launchers use the `HELM_` prefix. The browser uses `aipm.helm.*` keys for tabs, preferences and document sessions. Existing installations need to migrate these locations before opening projects.

## Migration

1. Quit the desktop app and stop web servers. Back up the entire checkout including hidden directories, credentials, memory, sessions and project files. Keep the copy private.
2. In a working copy, rename the previous hidden local directory containing `data/home/` to `.helm-local/`. Rename the workbench metadata directory under the projects root and each project to `.helm/`. Stop if any destination already exists and compare both copies first.
3. Update custom launchers to set `HELM_PROJECT_ROOT`, `HELM_DATA_DIR`, `HELM_MEMORY_DIR` and `HELM_FEISHU_CONFIG_DIR`. Point them at the migrated folders. Keep the existing `DSH_HOME` contents, including the credential file.
4. Retain the original profile and session archive until you verify previous conversations. For a separate browser profile, restore the saved tabs and preferences under the corresponding `aipm.helm.*` keys. Historical project memory records use `<!-- LZX:{…} -->` after saving. Preserve each record’s ID, source and timestamp.
5. Rebuild the desktop app. Check an existing conversation, project, version, memory and account in HELM. If anything is missing, quit before writing new content and recover the original copy.
