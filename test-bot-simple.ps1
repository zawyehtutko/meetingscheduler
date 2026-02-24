$ErrorActionPreference = "Stop"

Write-Host "`n=== Testing Slack Bot ===" -ForegroundColor Cyan

# Load bot token
$envFile = Get-Content ".env.local"
$botToken = ($envFile | Where-Object { $_ -match "^SLACK_BOT_TOKEN=" }) -replace "^SLACK_BOT_TOKEN=", ""
$userId = "U0ADXN5MSG0"

# Test 1: Auth
Write-Host "`n1. Testing bot authentication..." -ForegroundColor Yellow
$auth = Invoke-RestMethod -Uri "https://slack.com/api/auth.test" -Method POST -Headers @{
    "Authorization" = "Bearer $botToken"
}

if ($auth.ok) {
    Write-Host "SUCCESS - Bot: $($auth.user), Team: $($auth.team)" -ForegroundColor Green
} else {
    Write-Host "FAILED - $($auth.error)" -ForegroundColor Red
    exit 1
}

# Test 2: Open DM channel
Write-Host "`n2. Opening DM channel..." -ForegroundColor Yellow
$channelBody = @{ users = $userId } | ConvertTo-Json
$channel = Invoke-RestMethod -Uri "https://slack.com/api/conversations.open" -Method POST -Headers @{
    "Authorization" = "Bearer $botToken"
    "Content-Type" = "application/json"
} -Body $channelBody

if ($channel.ok) {
    Write-Host "SUCCESS - Channel: $($channel.channel.id)" -ForegroundColor Green
    $channelId = $channel.channel.id
} else {
    Write-Host "FAILED - $($channel.error)" -ForegroundColor Red
    Write-Host "`nThe bot may not be installed in your workspace!" -ForegroundColor Yellow
    Write-Host "Visit: https://api.slack.com/apps/A0ADJM8TRMS/install-on-team" -ForegroundColor Cyan
    exit 1
}

# Test 3: Send message
Write-Host "`n3. Sending test message..." -ForegroundColor Yellow
$msgBody = @{
    channel = $channelId
    text = "TEST: Meeting Scheduler bot is working! Reply to this message to test."
} | ConvertTo-Json

$msg = Invoke-RestMethod -Uri "https://slack.com/api/chat.postMessage" -Method POST -Headers @{
    "Authorization" = "Bearer $botToken"
    "Content-Type" = "application/json"
} -Body $msgBody

if ($msg.ok) {
    Write-Host "SUCCESS - Message sent!" -ForegroundColor Green
    Write-Host "`nCheck your Slack app for the test message!" -ForegroundColor Cyan
} else {
    Write-Host "FAILED - $($msg.error)" -ForegroundColor Red
}

Write-Host ""
