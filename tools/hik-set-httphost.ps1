# Points a Hikvision terminal's HTTP Listening at a host, trying the request
# formats different firmware accept. Stops at the first "OK".
#
#   powershell -ExecutionPolicy Bypass -File tools\hik-set-httphost.ps1
#   powershell -ExecutionPolicy Bypass -File tools\hik-set-httphost.ps1 -Device 192.168.0.64 -HostIp 192.168.0.17 -Port 8099 -Path /hik
param(
  [string]$Device = "192.168.0.64",
  [string]$HostIp = "192.168.0.17",
  [int]$Port = 8099,
  [string]$Path = "/hik",
  [string]$User = "admin"
)

$secure = Read-Host "Password for $User@$Device" -AsSecureString
$plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))

$ns = 'version="2.0" xmlns="http://www.isapi.org/ver20/XMLSchema"'

$core = @"
<url>$Path</url>
<protocolType>HTTP</protocolType>
<parameterFormatType>JSON</parameterFormatType>
<addressingFormatType>ipaddress</addressingFormatType>
<ipAddress>$HostIp</ipAddress>
<portNo>$Port</portNo>
<httpAuthenticationMethod>none</httpAuthenticationMethod>
"@

# Slot 2 exactly as the device reported it, so a whole-list PUT leaves it unchanged.
$slot2Untouched = @"
<HttpHostNotification $ns><id>2</id><url></url><protocolType></protocolType><parameterFormatType></parameterFormatType><addressingFormatType></addressingFormatType><portNo>0</portNo><userName></userName><httpAuthenticationMethod>none</httpAuthenticationMethod><SubscribeEvent><eventMode>all</eventMode></SubscribeEvent></HttpHostNotification>
"@

$attempts = @(
  @{ Name = "Whole list, slot 1 plain";           Url = "/ISAPI/Event/notification/httpHosts";
     Body = "<HttpHostNotificationList $ns><HttpHostNotification $ns><id>1</id>$core</HttpHostNotification>$slot2Untouched</HttpHostNotificationList>" },
  @{ Name = "Whole list, slot 1 + all events";    Url = "/ISAPI/Event/notification/httpHosts";
     Body = "<HttpHostNotificationList $ns><HttpHostNotification $ns><id>1</id>$core<SubscribeEvent><eventMode>all</eventMode></SubscribeEvent></HttpHostNotification>$slot2Untouched</HttpHostNotificationList>" },
  @{ Name = "Slot 1 only, + all events";          Url = "/ISAPI/Event/notification/httpHosts/1";
     Body = "<HttpHostNotification $ns><id>1</id>$core<SubscribeEvent><eventMode>all</eventMode></SubscribeEvent></HttpHostNotification>" },
  @{ Name = "Slot 2 only, + all events";          Url = "/ISAPI/Event/notification/httpHosts/2";
     Body = "<HttpHostNotification $ns><id>2</id>$core<userName></userName><SubscribeEvent><eventMode>all</eventMode></SubscribeEvent></HttpHostNotification>" }
)

$tmp = [IO.Path]::GetTempFileName()
$ok = $false
foreach ($a in $attempts) {
  [IO.File]::WriteAllText($tmp, $a.Body, (New-Object Text.UTF8Encoding $false))
  $resp = & curl.exe -s --digest -u "${User}:$plain" -X PUT -H "Content-Type: application/xml" --data-binary "@$tmp" "http://$Device$($a.Url)"
  $status = ([regex]::Match(($resp -join ""), "<statusString>(.*?)</statusString>")).Groups[1].Value
  $sub = ([regex]::Match(($resp -join ""), "<subStatusCode>(.*?)</subStatusCode>")).Groups[1].Value
  Write-Host ("{0,-36} -> {1} {2}" -f $a.Name, $status, $sub)
  if ($status -eq "OK") { $ok = $true; break }
}
Remove-Item $tmp -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "Current HTTP Listening config on the device:"
& curl.exe -s --digest -u "${User}:$plain" "http://$Device/ISAPI/Event/notification/httpHosts"
$plain = $null

if (-not $ok) { Write-Host "`nNo format was accepted - paste this output back to Claude." }
