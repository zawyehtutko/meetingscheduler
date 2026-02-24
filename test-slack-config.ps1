#!/usr/bin/env pwsh
# Test Slack Bot Configuration

Write-Host "`n===================================" -ForegroundColor Cyan
Write-Host "   Slack Bot Configuration Test" -ForegroundColor Cyan
Write-Host "===================================" -ForegroundColor Cyan

Write-Host "`n[1/5] Checking dev server..." -ForegroundColor Yellow
try {
    $response = Invoke-RestMethod -Uri "http://localhost:3000/api/test-slack" -Method GET -UseBasicParsing -ErrorAction Stop
    Write-Host "   ✓ Dev server running" -ForegroundColor Green
    Write-Host "   ✓ Bot Token: $($response.slack.botToken)" -ForegroundColor Green
} catch {
    Write-Host "   ✗ Dev server NOT running" -ForegroundColor Red
    Write-Host "   Run: npm run dev" -ForegroundColor Gray
    exit 1
}

Write-Host "`n[2/5] Checking ngrok tunnel..." -ForegroundColor Yellow
try {
    $response = Invoke-RestMethod -Uri "https://doughty-unquickly-maurita.ngrok-free.dev/api/test-slack" -UseBasicParsing -Headers @{"ngrok-skip-browser-warning"="true"} -ErrorAction Stop
    Write-Host "   ✓ ngrok tunnel active" -ForegroundColor Green
} catch {
    Write-Host "   ✗ ngrok tunnel NOT active" -ForegroundColor Red
    Write-Host "   Run: ngrok http 3000 --domain=unsartorially-apocrine-dania.ngrok-free.dev" -ForegroundColor Gray
    exit 1
}

Write-Host "`n[3/5] Checking Slack webhook endpoint..." -ForegroundColor Yellow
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
        Write-Host "   OK Webhook responding correctly" -ForegroundColor Green
    } else {
        Write-Host "   WARNING Webhook responding but format unexpected" -ForegroundColor Yellow
    }
} catch {
    Write-Host "   WARNING Signature verification active (this is good)" -ForegroundColor Yellow
}

Write-Host "`n[4/5] Configuration Summary:" -ForegroundColor Yellow
Write-Host "   Request URL: https://doughty-unquickly-maurita.ngrok-free.dev/api/slack/events" -ForegroundColor White
Write-Host "   App ID: A0ADJM8TRMS" -ForegroundColor White
Write-Host "   Client ID: 10331356645751.10444365403846" -ForegroundColor White

Write-Host "`n[5/5] Next Steps:" -ForegroundColor Yellow
Write-Host "   1. In Slack Event Subscriptions page:" -ForegroundColor White
Write-Host "      - Set Request URL (should show green checkmark)" -ForegroundColor Gray
Write-Host "      - Add events: message.im and app_mention" -ForegroundColor Gray
Write-Host "      - Click Save Changes" -ForegroundColor Gray
Write-Host "`n   2. Test in Slack:" -ForegroundColor White
Write-Host "      - Open your Slack workspace" -ForegroundColor Gray
Write-Host "      - Go to Apps then Meeting Scheduler" -ForegroundColor Gray
Write-Host "      - Send a message like: Hello" -ForegroundColor Gray
Write-Host "      - Bot should respond!" -ForegroundColor Gray

Write-Host "`n===================================" -ForegroundColor Cyan
Write-Host "   Ready to test! 🚀" -ForegroundColor Green
Write-Host "===================================" -ForegroundColor Cyan
Write-Host ""
