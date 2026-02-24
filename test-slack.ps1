# Test Slack Bot Configuration

Write-Host ""
Write-Host "===================================`n" -ForegroundColor Cyan
Write-Host "   Slack Bot Configuration Test`n" -ForegroundColor Cyan
Write-Host "===================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "[1/4] Checking dev server..." -ForegroundColor Yellow
try {
    $response = Invoke-RestMethod -Uri "http://localhost:3000/api/test-slack" -Method GET -UseBasicParsing -ErrorAction Stop
    Write-Host "   OK Dev server running" -ForegroundColor Green
    Write-Host "   Bot Token: $($response.slack.botToken)" -ForegroundColor Green
} catch {
    Write-Host "   FAIL Dev server NOT running" -ForegroundColor Red
    Write-Host "   Run: npm run dev" -ForegroundColor Gray
    exit 1
}

Write-Host ""
Write-Host "[2/4] Checking ngrok tunnel..." -ForegroundColor Yellow
try {
    Invoke-RestMethod -Uri "https://doughty-unquickly-maurita.ngrok-free.dev/api/test-slack" -UseBasicParsing -Headers @{"ngrok-skip-browser-warning"="true"} -ErrorAction Stop | Out-Null
    Write-Host "   OK ngrok tunnel active" -ForegroundColor Green
} catch {
    Write-Host "   FAIL ngrok tunnel NOT active" -ForegroundColor Red
    Write-Host "   Run: ngrok http 3000 --domain=unsartorially-apocrine-dania.ngrok-free.dev" -ForegroundColor Gray
    exit 1
}

Write-Host ""
Write-Host "[3/4] Configuration Summary:" -ForegroundColor Yellow
Write-Host "   Request URL: https://doughty-unquickly-maurita.ngrok-free.dev/api/slack/events" -ForegroundColor White
Write-Host "   App ID: A0ADJM8TRMS" -ForegroundColor White
Write-Host "   Client ID: 10331356645751.10444365403846" -ForegroundColor White

Write-Host ""
Write-Host "[4/4] Next Steps:" -ForegroundColor Yellow
Write-Host "   1. In Slack Event Subscriptions page:" -ForegroundColor White
Write-Host "      - Set Request URL above (wait for green checkmark)" -ForegroundColor Gray
Write-Host "      - Add events: message.im and app_mention" -ForegroundColor Gray
Write-Host "      - Click Save Changes" -ForegroundColor Gray
Write-Host ""
Write-Host "   2. Test in Slack:" -ForegroundColor White
Write-Host "      - Open your Slack workspace" -ForegroundColor Gray
Write-Host "      - Go to Apps then Meeting Scheduler" -ForegroundColor Gray
Write-Host "      - Send message: Hello" -ForegroundColor Gray
Write-Host "      - Bot should respond!" -ForegroundColor Gray

Write-Host ""
Write-Host "===================================" -ForegroundColor Cyan
Write-Host "   Ready to test!" -ForegroundColor Green
Write-Host "===================================" -ForegroundColor Cyan
Write-Host ""
