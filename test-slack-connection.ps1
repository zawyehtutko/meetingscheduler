# Test Slack bot connection
$ErrorActionPreference = "Stop"

Write-Host "`n=== Testing Slack Bot Connection ===" -ForegroundColor Cyan

# Load environment variables
$envFile = Get-Content ".env.local"
$botToken = ($envFile | Where-Object { $_ -match "^SLACK_BOT_TOKEN=" }) -replace "^SLACK_BOT_TOKEN=", ""
$userId = "U0ADXN5MSG0"

Write-Host "`nStep 1: Testing bot auth..." -ForegroundColor Yellow
$authTest = Invoke-RestMethod -Uri "https://slack.com/api/auth.test" -Method POST -Headers @{
    "Authorization" = "Bearer $botToken"
    "Content-Type" = "application/json"
}

if ($authTest.ok) {
    Write-Host "[OK] Bot authenticated" -ForegroundColor Green
    Write-Host "  Bot: $($authTest.user)" -ForegroundColor White
    Write-Host "  Team: $($authTest.team)" -ForegroundColor White
} else {
    Write-Host "[ERROR] Auth failed: $($authTest.error)" -ForegroundColor Red
    exit 1
}

Write-Host "`nStep 2: Opening DM channel..." -ForegroundColor Yellow
$channelBody = @{
    users = $userId
} | ConvertTo-Json

$channelResult = Invoke-RestMethod -Uri "https://slack.com/api/conversations.open" -Method POST -Headers @{
    "Authorization" = "Bearer $botToken"
    "Content-Type" = "application/json"
} -Body $channelBody

if ($channelResult.ok) {
    Write-Host "[OK] DM channel opened: $($channelResult.channel.id)" -ForegroundColor Green
    $channelId = $channelResult.channel.id
} else {
    Write-Host "[ERROR] Failed to open DM: $($channelResult.error)" -ForegroundColor Red
    
    if ($channelResult.error -eq "channel_not_found" -or $channelResult.error -eq "user_not_found") {
        Write-Host "`n=== ACTION REQUIRED ===" -ForegroundColor Yellow
        Write-Host "The bot needs to be added to your Slack workspace!" -ForegroundColor White
        Write-Host "`nSteps:" -ForegroundColor Cyan
        Write-Host "1. Open your Slack workspace" -ForegroundColor White
        Write-Host "2. Click on your workspace name (top left)" -ForegroundColor White
        Write-Host "3. Go to 'Settings & administration' > 'Manage apps'" -ForegroundColor White
        Write-Host "4. Find 'Meeting Scheduler' app" -ForegroundColor White
        Write-Host "5. Make sure it's installed and has proper permissions" -ForegroundColor White
        Write-Host "`nOR go to:" -ForegroundColor Cyan
        Write-Host "https://api.slack.com/apps/A0ADJM8TRMS/install-on-team" -ForegroundColor Yellow
    }
    exit 1
}

Write-Host "`nStep 3: Sending test message..." -ForegroundColor Yellow
$messageBody = @{
    channel = $channelId
    text = "Test message from Meeting Scheduler bot! If you see this, the bot is working correctly."
} | ConvertTo-Json

$messageResult = Invoke-RestMethod -Uri "https://slack.com/api/chat.postMessage" -Method POST -Headers @{
    "Authorization" = "Bearer $botToken"
    "Content-Type" = "application/json"
} -Body $messageBody

if ($messageResult.ok) {
    Write-Host "[OK] Test message sent!" -ForegroundColor Green
    Write-Host "`nCheck your Slack app now - you should see the test message!" -ForegroundColor Cyan
} else {
    Write-Host "[ERROR] Failed to send message: $($messageResult.error)" -ForegroundColor Red
}

Write-Host ""
