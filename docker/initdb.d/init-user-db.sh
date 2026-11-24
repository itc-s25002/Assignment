#!/usr/bin/env bash
set -e

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
  CREATE USER express ENCRYPTED PASSWORD 'bun+typescript';
  CREATE DATABASE forum_system OWNER express;
  GRANT ALL ON DATABASE forum_system TO express;
  CREATE DATABASE forum_system_s OWNER express;
  GRANT ALL ON DATABASE forum_system_s TO express;
EOSQL