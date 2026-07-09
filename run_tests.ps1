# AURA test runner script
# Executed by user to pipe console assertions in UTF-8.

Write-Host "Running AURA assertions & logic validations..." -ForegroundColor Cyan
node test_endpoints.js | Out-File -Encoding utf8 test_report.txt
Write-Host "Test execution complete! Results saved to test_report.txt." -ForegroundColor Green
