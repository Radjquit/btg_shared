# Links the skills of btg_shared into the Windows user profile, so that Claude Code
# finds them from any folder. Run it once, and again when a skill is added:
#   powershell -ExecutionPolicy Bypass -File scripts\link-skills.ps1
$ErrorActionPreference = 'Stop'

$source = Join-Path $PSScriptRoot '..\.claude\skills' | Resolve-Path
$target = Join-Path $HOME '.claude\skills'
New-Item -ItemType Directory -Path $target -Force | Out-Null

foreach ($skill in Get-ChildItem -Path $source -Directory) {
    $link = Join-Path $target $skill.Name
    if (Test-Path $link) {
        Write-Host "Skipped $($skill.Name): $link already exists."
        continue
    }
    # A junction, because a symbolic link needs administrator rights on Windows.
    New-Item -ItemType Junction -Path $link -Target $skill.FullName | Out-Null
    Write-Host "Linked $($skill.Name)."
}
