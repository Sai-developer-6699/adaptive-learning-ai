import os
import subprocess
from datetime import datetime
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("backup_db")

def run_backup():
    db_name = os.getenv("DB_NAME", "neurotutor")
    db_user = os.getenv("DB_USER", "postgres")
    db_password = os.getenv("DB_PASSWORD", "Postgresql@2004")
    db_host = os.getenv("DB_HOST", "db")
    db_port = os.getenv("DB_PORT", "5432")
    
    # Determine local directory path based on environment
    backup_dir = "/app/backups" if os.path.exists("/app") else "./backups"
    os.makedirs(backup_dir, exist_ok=True)
    
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_filename = f"{db_name}_backup_{timestamp}.sql.gz"
    backup_path = os.path.join(backup_dir, backup_filename)
    
    logger.info(f"Starting database backup for '{db_name}'...")
    
    # Set PGPASSWORD environment variable for pg_dump execution
    env = os.environ.copy()
    env["PGPASSWORD"] = db_password
    
    try:
        # Run pg_dump and compress with gzip
        cmd = f"pg_dump -h {db_host} -p {db_port} -U {db_user} -d {db_name} | gzip > {backup_path}"
        subprocess.run(cmd, shell=True, env=env, check=True)
        logger.info(f"Database backup completed successfully: {backup_path}")
        
        # Retention Policy: Keep only the last 14 backups
        backups = sorted(
            [os.path.join(backup_dir, f) for f in os.listdir(backup_dir) if f.endswith(".sql.gz")]
        )
        if len(backups) > 14:
            to_delete = backups[:-14]
            for f in to_delete:
                os.remove(f)
                logger.info(f"Deleted old backup file: {f}")
    except Exception as e:
        logger.error(f"Database backup failed: {e}")

if __name__ == "__main__":
    run_backup()
