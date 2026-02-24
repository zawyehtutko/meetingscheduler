$ErrorActionPreference = "Stop"

# Send a demo message showing how to use the bot
$envFile = Get-Content ".env.local"
$botToken = ($envFile | Where-Object { $_ -match "^SLACK_BOT_TOKEN=" }) -replace "^SLACK_BOT_TOKEN=", ""
$userId = "U0ADXN5MSG0"

# Open DM channel
$channelBody = @{ users = $userId } | ConvertTo-Json
$channel = Invoke-RestMethod -Uri "https://slack.com/api/conversations.open" -Method POST -Headers @{
    "Authorization" = "Bearer $botToken"
    "Content-Type" = "application/json"
} -Body $channelBody

if (!$channel.ok) {
    Write-Host "ERROR: $($channel.error)" -ForegroundColor Red
    exit 1
}

$channelId = $channel.channel.id

# Send demo message
$demoMessage = "Meeting Scheduler Bot is Ready!`n`nI can create Google Calendar events for you.`n`nTry sending me:`n- Schedule meeting with john@test.com tomorrow at 2pm`n- 30 min call with sarah@company.com next Tuesday`n- Meet with team@example.com next week`n`nI'll respond with 3 time slots. Reply with 1, 2, or 3 to book!`n`nThe event will be automatically added to your Google Calendar!"

$msgBody = @{
    channel = $channelId
    text = $demoMessage
} | ConvertTo-Json -Depth 3

$msg = Invoke-RestMethod -Uri "https://slack.com/api/chat.postMessage" -Method POST -Headers @{
    "Authorization" = "Bearer $botToken"
    "Content-Type" = "application/json"
} -Body $msgBody

if ($msg.ok) {
    Write-Host "`n[SUCCESS] Demo message sent to your Slack!" -ForegroundColor Green
    Write-Host "`nCheck your Slack app now - you should see:" -ForegroundColor Cyan
    Write-Host "  1. The demo message explaining how to use the bot" -ForegroundColor White
    Write-Host "  2. You can now send a real scheduling request!" -ForegroundColor White
    Write-Host "`nTry sending: 'Schedule meeting with john@test.com tomorrow at 2pm'" -ForegroundColor Yellow
} else {
    Write-Host "[ERROR] $($msg.error)" -ForegroundColor Red
}

Write-Host ""
