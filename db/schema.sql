CREATE EXTENSION IF NOT EXISTS postgis;

DROP TABLE IF EXISTS healthcare_facilities;

CREATE TABLE healthcare_facilities (
  id        SERIAL PRIMARY KEY,
  name      VARCHAR(150) NOT NULL,
  category  VARCHAR(30)  NOT NULL,
  address   TEXT,
  area      VARCHAR(60),
  timings   VARCHAR(120),
  open_24h  BOOLEAN DEFAULT FALSE,
  rating    NUMERIC(2,1),
  geom      GEOMETRY(Point, 4326) NOT NULL
);

CREATE INDEX idx_facilities_geom ON healthcare_facilities USING GIST (geom);