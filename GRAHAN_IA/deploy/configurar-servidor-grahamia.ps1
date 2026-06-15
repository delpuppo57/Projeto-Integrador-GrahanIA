$GrahamiaServerConfig = @{
    ProjectRoot = "C:\Users\Administrator\Desktop\GRAHAN_IA\GRAHAN_IA"
    NginxRoot = "C:\nginx-1.30.2"
    FrontendPort = 8080
    BackendHost = "127.0.0.1"
    BackendPort = 8000
    BackendEntry = "main:app"
    ApiPrefix = "/api"
}

$ProjectRoot = $GrahamiaServerConfig.ProjectRoot
$NginxRoot = $GrahamiaServerConfig.NginxRoot
$FrontendPort = $GrahamiaServerConfig.FrontendPort
$BackendHost = $GrahamiaServerConfig.BackendHost
$BackendPort = $GrahamiaServerConfig.BackendPort
$BackendEntry = $GrahamiaServerConfig.BackendEntry

$BackendRoot = Join-Path $ProjectRoot "backend"
$NginxExe = Join-Path $NginxRoot "nginx.exe"
$NginxConfPath = Join-Path $NginxRoot "conf\nginx.conf"
$ProjectRootForNginx = $ProjectRoot.Replace("\", "/")

if (-not (Test-Path -LiteralPath $ProjectRoot)) {
    throw "ProjectRoot nao encontrado: $ProjectRoot"
}

if (-not (Test-Path -LiteralPath $BackendRoot)) {
    throw "Backend nao encontrado: $BackendRoot"
}

if (-not (Test-Path -LiteralPath $NginxExe)) {
    throw "nginx.exe nao encontrado: $NginxExe"
}

$NginxConf = @"
worker_processes 1;

events {
    worker_connections 1024;
}

http {
    include mime.types;
    default_type application/octet-stream;
    sendfile on;
    keepalive_timeout 65;

    server {
        listen $FrontendPort;
        server_name _;

        root $ProjectRootForNginx;
        index index.html;

        location / {
            try_files `$uri `$uri/ /index.html;
        }

        location /api/ {
            proxy_pass http://$BackendHost`:$BackendPort/;
            proxy_http_version 1.1;
            proxy_set_header Host `$host;
            proxy_set_header X-Real-IP `$remote_addr;
            proxy_set_header X-Forwarded-For `$proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto `$scheme;
        }
    }
}
"@

Set-Content -LiteralPath $NginxConfPath -Value $NginxConf -Encoding ASCII

Push-Location $NginxRoot
try {
    & $NginxExe -t
}
finally {
    Pop-Location
}

Write-Host ""
Write-Host "Configuracao do Nginx atualizada em: $NginxConfPath"
Write-Host ""
Write-Host "Para instalar dependencias do backend, se ainda nao existir .venv:"
Write-Host "cd `"$BackendRoot`""
Write-Host "py -m venv .venv"
Write-Host ".\.venv\Scripts\python.exe -m pip install --upgrade pip"
Write-Host ".\.venv\Scripts\python.exe -m pip install -r requirements.txt"
Write-Host ""
Write-Host "Para ligar o backend:"
Write-Host "cd `"$BackendRoot`""
Write-Host ".\.venv\Scripts\python.exe -m uvicorn $BackendEntry --host $BackendHost --port $BackendPort"
Write-Host ""
Write-Host "Para ligar ou recarregar o Nginx:"
Write-Host "cd `"$NginxRoot`""
Write-Host ".\nginx.exe"
Write-Host ".\nginx.exe -s reload"
Write-Host ""
Write-Host "Acesso local:"
Write-Host "http://127.0.0.1:$FrontendPort/"
Write-Host "http://127.0.0.1:$FrontendPort/api/saude"
