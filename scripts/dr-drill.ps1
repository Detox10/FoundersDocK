# Isolated PostgreSQL Backup & Restore Certification Drill (PROD-009)
param(
  [string]$Container = 'innovanta_postgres_dev',
  [string]$SourceDb = 'innovanta_test',
  [string]$VerifyDb = 'innovanta_restore_verify'
)

$ErrorActionPreference = 'Stop'
$dumpFile = '/tmp/innovanta_dr_drill.dump'

Write-Host "1. Creating logical pg_dump from $SourceDb..."
docker exec $Container pg_dump -U postgres -d $SourceDb --format=custom --no-owner --no-privileges -f $dumpFile
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed" }

Write-Host "2. Creating clean verification database $VerifyDb..."
docker exec $Container psql -U postgres -d innovanta -c "DROP DATABASE IF EXISTS $VerifyDb;"
docker exec $Container psql -U postgres -d innovanta -c "CREATE DATABASE $VerifyDb;"

Write-Host "3. Restoring dump into $VerifyDb..."
docker exec $Container pg_restore -U postgres -d $VerifyDb --clean --if-exists --no-owner --no-privileges $dumpFile

Write-Host "4. Comparing row counts..."
$tables = @('User', 'Profile', 'ConnectionRequest', 'Idea', 'Project', 'Message', 'Notification', 'OutboxEvent')
foreach ($t in $tables) {
  $sql = "SELECT count(*) FROM `"$t`";"
  $srcCount = ($sql | docker exec -i $Container psql -U postgres -d $SourceDb -t -A).Trim()
  $dstCount = ($sql | docker exec -i $Container psql -U postgres -d $VerifyDb -t -A).Trim()
  Write-Host "  $t : source=$srcCount restored=$dstCount"
  if ($srcCount -ne $dstCount) { throw "Row count mismatch for $t ($srcCount != $dstCount)" }
}

Write-Host "5. Cleaning up $VerifyDb and dump..."
docker exec $Container psql -U postgres -d innovanta -c "DROP DATABASE IF EXISTS $VerifyDb;"
docker exec $Container rm -f $dumpFile
Write-Host "DR_DRILL_PASSED=True"

