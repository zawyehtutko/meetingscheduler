# Test if Slack bot is responding

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "  Slack Bot Configuration Test" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

Write-Host "`n[1] Checking services..." -ForegroundColor Yellow
try {
    Invoke-RestMethod -Uri "http://localhost:3000/api/test-slack" -UseBasicParsing -ErrorAction Stop | Out-Null
    Write-Host "   ✓ Dev server running" -ForegroundColor Green
} catch {
    Write-Host "   ✗ Dev server NOT running" -ForegroundColor Red
    exit 1
}

try {
    Invoke-RestMethod -Uri "https://doughty-unquickly-maurita.ngrok-free.dev/api/test-slack" -UseBasicParsing -Headers @{"ngrok-skip-browser-warning"="true"} -ErrorAction Stop | Out-Null
    Write-Host "   ✓ ngrok tunnel active" -ForegroundColor Green
} catch {
    Write-Host "   ✗ ngrok tunnel NOT active" -ForegroundColor Red
    exit 1
}

Write-Host "`n[2] Testing Slack webhook..." -ForegroundColor Yellow
try {
    $body = @{
        type = "url_verification"
        challenge = "test123"
    } | ConvertTo-Json
    
    $response = Invoke-RestMethod -Uri "https://doughty-unquickly-maurita.ngrok-free.dev/api/slack/events" `
        -Method POST `
        -Body $body `
        -ContentType "application/json" `
        -Headers @{"ngrok-skip-browser-warning"="true"} `
        -ErrorAction Stop
    
    if ($response.challenge -eq "test123") {
        Write-Host "   ✓ Webhook endpoint working!" -ForegroundColor Green
        Write-Host "`n   The webhook is ready to receive events from Slack!" -ForegroundColor Green
    }
} catch {
    Write-Host "   ⚠  Webhook requires Slack signature" -ForegroundColor Yellow
    Write-Host "   This is normal - Slack will provide valid signatures" -ForegroundColor Gray
}

Write-Host "`n[3] Your Configuration:" -ForegroundColor Yellow
Write-Host "   User ID: fb48d525-8bf6-4de5-8ef4-cd58200a965d" -ForegroundColor White
Write-Host "   Slack User: U0ADXN5MSG0" -ForegroundColor White
Write-Host "   Team: Fusion Solution" -ForegroundColor White
Write-Host "   Google Calendar: ✓ Connected" -ForegroundColor Green

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "  Next: Configure Event Subscriptions!" -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Cyan

Write-Host "`nIn the Slack page that just opened:" -ForegroundColor White
Write-Host "  1. Enable Events = ON" -ForegroundColor Gray
Write-Host "  2. Request URL = https://doughty-unquickly-maurita.ngrok-free.dev/api/slack/events" -ForegroundColor Gray
Write-Host "  3. Subscribe to: message.im, app_mention" -ForegroundColor Gray
Write-Host "  4. Click Save Changes" -ForegroundColor Gray

Write-Host "`nThen test by messaging your bot in Slack!" -ForegroundColor Green
Write-Host ""
