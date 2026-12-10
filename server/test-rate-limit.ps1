$ErrorActionPreference = 'Stop'

Write-Host "Sending 12 rapid requests to /api/check..."
Write-Host "Expected: 10 x 202 (Accepted), then 2 x 429 (Too Many Requests)"
Write-Host ""

for ($i = 1; $i -le 12; $i++) {
    $response = $null
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:3000/api/check" `
            -Method POST `
            -Headers @{ "Content-Type" = "application/json" } `
            -Body '{"url":"https://example.com"}' `
            -UseBasicParsing `
            -ErrorAction Stop
        Write-Host "Request $($i): Status $($response.StatusCode)"
    } catch {
        $statusCode = $_.Exception.Response.StatusCode.value__
        Write-Host "Request $($i): Status $statusCode"
        $retryAfter = $_.Exception.Response.Headers["Retry-After"]
        if ($retryAfter) {
            Write-Host "            Retry-After: $retryAfter seconds"
        }
    }
}
Write-Host ""
Write-Host "Done. Check the status codes above."
