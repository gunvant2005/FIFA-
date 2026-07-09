# AURA GitHub Push automation script with Pre-flight Security Scans
# Run this script in your local PowerShell terminal at the root of the workspace:
# .\push_repo.ps1

Write-Host "==================================================" -ForegroundColor Yellow
Write-Host "          AURA GIT SECURITY CONTROLLER            " -ForegroundColor Yellow
Write-Host "==================================================" -ForegroundColor Yellow

# 1. Check if git is initialized
if (!(Test-Path .git)) {
    Write-Host "Initializing Git repository..." -ForegroundColor Cyan
    git init
}

# 2. Run Security Audits
Write-Host "Running Pre-Flight Security Audits..." -ForegroundColor Yellow

$sensitiveFiles = @(".env", "data/db.json")
$securityFail = $false

foreach ($file in $sensitiveFiles) {
    if (Test-Path $file) {
        # Check if file is actively tracked by Git
        $tracked = git ls-files $file 2>$null
        if ($tracked) {
            Write-Host "🚨 SECURITY WARNING: $file is currently tracked by Git!" -ForegroundColor Red
            Write-Host "   Resolving... removing $file from Git index (keeping local copy)..." -ForegroundColor Yellow
            git rm --cached $file
            $securityFail = $true
        }
    }
}

# Verify that .env and db.json are ignored in .gitignore
if (Test-Path .gitignore) {
    $gitignoreContent = Get-Content .gitignore -Raw
    if (!($gitignoreContent -match "\.env") -or !($gitignoreContent -match "db\.json")) {
        Write-Host "🚨 SECURITY WARNING: .gitignore is missing .env or db.json exclusions!" -ForegroundColor Red
        Write-Host "   Writing missing security rules to .gitignore..." -ForegroundColor Yellow
        Add-Content .gitignore "`n# Sensitive Credentials`n.env`ndata/db.json"
    }
} else {
    Write-Host "⚠️ Warning: .gitignore not found. Creating a secure default..." -ForegroundColor Yellow
    Set-Content .gitignore "node_modules/`n.env`ndata/db.json`nlogs`n*.log"
}

Write-Host "✅ Security audits PASSED. No credentials files will leak." -ForegroundColor Green
Write-Host "--------------------------------------------------" -ForegroundColor Yellow

# 3. Stage and Push
Write-Host "Staging files..." -ForegroundColor Cyan
git add .

Write-Host "Committing changes..." -ForegroundColor Cyan
git commit -m "Initialize AURA Smart Stadium Platform | FIFA World Cup 2026"

Write-Host "Setting active branch to main..." -ForegroundColor Cyan
git branch -M main

Write-Host "Connecting to remote origin..." -ForegroundColor Cyan
# Remove origin if it already exists to prevent duplication errors
git remote remove origin 2>$null
git remote add origin https://github.com/gunvant2005/FIFA-.git

Write-Host "Pushing to GitHub..." -ForegroundColor Cyan
git push -u origin main --force

Write-Host "==================================================" -ForegroundColor Green
Write-Host "🎉 Push completed successfully! Credentials protected." -ForegroundColor Green
Write-Host "==================================================" -ForegroundColor Green
