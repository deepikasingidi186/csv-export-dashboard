# Live CSV Export Dashboard with Real-Time Progress

## Overview
This project implements a backend service that performs large CSV exports while providing real-time progress updates to a frontend dashboard using WebSockets.

The system simulates a typical SaaS export feature where users can export large datasets and monitor the progress live.

## Architecture

The system consists of three main components:

- **Application Server**
  - Node.js + Express
  - REST API
  - WebSocket server

- **Database**
  - PostgreSQL
  - Stores user data

- **Message System**
  - Redis (for Pub/Sub capability)

Docker Compose orchestrates all services.


Client (Browser Dashboard)
│
│ WebSocket
▼
Application Server (Node.js)
│
│ Query chunks
▼
PostgreSQL Database


## Features

- Start CSV export jobs
- Stream database records in chunks
- Real-time progress updates using WebSockets
- Export cancellation support
- CSV file download endpoint
- Dockerized infrastructure
- Database seeded with 100,000 users

## API Endpoints

### Start Export


POST /api/exports


Response:

```json
{
  "exportId": "string"
}
List Export Jobs
GET /api/exports
Download Export
GET /api/exports/{exportId}/download
Health Check
GET /health
WebSocket Endpoint
ws://localhost:8080/ws/exports/{exportId}

Used to receive real-time updates during export.

Example message:

{
  "exportId": "string",
  "status": "processing",
  "progress": {
    "total": 100000,
    "processed": 20000,
    "percentage": 20
  }
}
Project Structure
csv-export-dashboard
│
├── app
│   ├── server.js
│   ├── package.json
│   └── index.html
│
├── seeds
│   └── init.sql
│
├── docker-compose.yml
├── Dockerfile
├── .env.example
└── README.md
Setup Instructions
1. Clone the repository
git clone https://github.com/deepikasingidi186/csv-export-dashboard.git
cd csv-export-dashboard
2. Start the application
docker-compose up --build
3. Open the dashboard
http://localhost:8080/index.html

Click Start Export to begin a CSV export and observe real-time progress updates.

Database Seeding

On container startup the database automatically creates the users table and inserts 100,000 records using the script in:

seeds/init.sql
Technology Stack

Node.js

Express

WebSocket

PostgreSQL

Redis

Docker

Docker Compose

Future Improvements

Persistent job storage

Authentication for WebSocket connections

Job queue using BullMQ

Scalable worker processes