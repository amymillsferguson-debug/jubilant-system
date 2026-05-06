# CEU Tracking Tool - Deployment Guide

Complete step-by-step instructions for deploying the CEU Tracking Tool to production.

## Table of Contents
1. [Prerequisites](#prerequisites)
2. [Local Development Setup](#local-development-setup)
3. [Database Setup](#database-setup)
4. [Backend Deployment](#backend-deployment)
5. [Frontend Deployment](#frontend-deployment)
6. [Docker Deployment](#docker-deployment)
7. [Environment Configuration](#environment-configuration)
8. [AWS Setup](#aws-setup-optional)
9. [Production Checklist](#production-checklist)

---

## Prerequisites

### Required Software
- **Node.js** 16+ ([Download](https://nodejs.org/))
- **npm** 8+ (comes with Node.js)
- **PostgreSQL** 12+ ([Download](https://www.postgresql.org/download/))
- **Git** ([Download](https://git-scm.com/))
- **Docker & Docker Compose** (optional, for containerized deployment)

### Accounts & Services
- **AWS Account** (for S3 file storage)
- **Domain Name** (for production)
- **SSL Certificate** (Let's Encrypt or similar)

### Verify Installation
```bash
node --version     # Should be v16 or higher
npm --version      # Should be 8 or higher
psql --version     # Should be 12 or higher
git --version      # Should be installed
```

---

## Local Development Setup

### 1. Clone Repository
```bash
git clone https://github.com/amymillsferguson-debug/jubilant-system.git
cd jubilant-system
```

### 2. Checkout Feature Branch
```bash
git checkout feature/ceu-tracking-tool
```

### 3. Install Backend Dependencies
```bash
cd backend
npm install
```

### 4. Install Frontend Dependencies
```bash
cd ../frontend
npm install
cd ..
```

### 5. Create Environment Files

**Backend** (`backend/.env`):
```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` with your configuration:
```env
NODE_ENV=development
PORT=5000

# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=ceu_tracking
DB_USER=postgres
DB_PASSWORD=your_secure_password
DB_POOL_SIZE=20

# JWT
JWT_SECRET=your-super-secret-jwt-key-change-this
JWT_EXPIRES_IN=24h

# AWS S3
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=your_aws_access_key
AWS_SECRET_ACCESS_KEY=your_aws_secret_key
AWS_S3_BUCKET=ceu-tracking-bucket

# Email (optional, for future notifications)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASSWORD=your_app_password
SMTP_FROM=noreply@ceutracking.com

# URLs
FRONTEND_URL=http://localhost:3000
API_URL=http://localhost:5000
```

**Frontend** (`frontend/.env`):
```env
REACT_APP_API_URL=http://localhost:5000/api
```

---

## Database Setup

### 1. Create PostgreSQL Database
```bash
# Connect to PostgreSQL
psql -U postgres

# Create database
CREATE DATABASE ceu_tracking;

# Create user (if not existing)
CREATE USER ceu_admin WITH PASSWORD 'your_secure_password';

# Grant privileges
ALTER ROLE ceu_admin WITH CREATEDB;
GRANT ALL PRIVILEGES ON DATABASE ceu_tracking TO ceu_admin;

# Exit psql
\q
```

### 2. Run Schema
```bash
# Navigate to repo root
cd jubilant-system

# Run the schema
psql -U postgres -d ceu_tracking -f database/schema.sql
```

### 3. Verify Database
```bash
# Connect to database
psql -U postgres -d ceu_tracking

# List tables
\dt

# Expected tables:
# - users
# - employees
# - ceu_cycles
# - ceu_submissions
# - ceu_documentation
# - notifications
# - audit_log

# Exit
\q
```

---

## Backend Deployment

### 1. Build Backend
```bash
cd backend

# Install dependencies
npm install

# Build TypeScript
npm run build
```

### 2. Run Database Migrations
```bash
# Already done with schema.sql, but if needed:
npm run migrate  # (if migration scripts are added)
```

### 3. Start Backend Server
```bash
# Development
npm run dev

# Production
npm start
```

**Expected Output:**
```
CEU Tracking Tool API running on port 5000
Environment: production
```

### 4. Test Backend
```bash
# In another terminal
curl http://localhost:5000/health

# Expected response:
# {"status":"ok","timestamp":"2026-05-06T20:30:00.000Z"}
```

---

## Frontend Deployment

### 1. Build Frontend
```bash
cd frontend

# Install dependencies
npm install

# Build production bundle
npm run build
```

**Output:** `build/` directory created with optimized files

### 2. Run Frontend (Development)
```bash
npm start
```

**Output:** Opens http://localhost:3000

### 3. Serve Production Build (Local Testing)
```bash
# Install serve globally
npm install -g serve

# Serve production build
serve -s build -l 3000
```

### 4. Test Frontend
- Navigate to http://localhost:3000
- Test login/registration flow
- Verify API connectivity

---

## Docker Deployment

### 1. Create Dockerfile for Backend

**`backend/Dockerfile`:**
```dockerfile
FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./
RUN npm install --production

# Copy source
COPY . .

# Build
RUN npm run build

EXPOSE 5000

CMD ["npm", "start"]
```

### 2. Create Dockerfile for Frontend

**`frontend/Dockerfile`:**
```dockerfile
FROM node:18-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .
RUN npm run build

# Production stage
FROM nginx:alpine

COPY --from=builder /app/build /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
```

### 3. Create Docker Compose File

**`docker-compose.yml`:**
```yaml
version: '3.8'

services:
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_DB: ceu_tracking
      POSTGRES_USER: ceu_admin
      POSTGRES_PASSWORD: your_secure_password
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./database/schema.sql:/docker-entrypoint-initdb.d/schema.sql
    ports:
      - "5432:5432"

  backend:
    build: ./backend
    ports:
      - "5000:5000"
    environment:
      NODE_ENV: production
      DB_HOST: postgres
      DB_PORT: 5432
      DB_NAME: ceu_tracking
      DB_USER: ceu_admin
      DB_PASSWORD: your_secure_password
      JWT_SECRET: your-super-secret-jwt-key
      AWS_ACCESS_KEY_ID: ${AWS_ACCESS_KEY_ID}
      AWS_SECRET_ACCESS_KEY: ${AWS_SECRET_ACCESS_KEY}
      AWS_S3_BUCKET: ceu-tracking-bucket
      FRONTEND_URL: http://localhost:3000
    depends_on:
      - postgres
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:5000/health"]
      interval: 30s
      timeout: 10s
      retries: 3

  frontend:
    build: ./frontend
    ports:
      - "80:80"
    environment:
      REACT_APP_API_URL: http://localhost:5000/api
    depends_on:
      - backend

volumes:
  postgres_data:
```

### 4. Run with Docker Compose
```bash
# Build and start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

---

## Environment Configuration

### Development
```env
NODE_ENV=development
DEBUG=true
CORS_ORIGIN=http://localhost:3000
```

### Staging
```env
NODE_ENV=staging
DEBUG=false
CORS_ORIGIN=https://staging.ceutracking.com
```

### Production
```env
NODE_ENV=production
DEBUG=false
CORS_ORIGIN=https://ceutracking.com
```

---

## AWS Setup (Optional)

### 1. Create S3 Bucket
```bash
aws s3 mb s3://ceu-tracking-bucket --region us-east-1
```

### 2. Configure Bucket Policy
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": "*",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::ceu-tracking-bucket/*"
    }
  ]
}
```

### 3. Create IAM User
```bash
# Create user for application
aws iam create-user --user-name ceu-tracking-app

# Attach policy
aws iam attach-user-policy --user-name ceu-tracking-app \
  --policy-arn arn:aws:iam::aws:policy/AmazonS3FullAccess

# Create access key
aws iam create-access-key --user-name ceu-tracking-app
```

### 4. Enable CORS on Bucket
```bash
aws s3api put-bucket-cors --bucket ceu-tracking-bucket --cors-configuration '{
  "CORSRules": [
    {
      "AllowedHeaders": ["*"],
      "AllowedMethods": ["GET", "POST", "PUT"],
      "AllowedOrigins": ["https://ceutracking.com"],
      "ExposeHeaders": ["ETag"],
      "MaxAgeSeconds": 3000
    }
  ]
}'
```

---

## Deployment to Cloud Platforms

### Heroku
```bash
# Install Heroku CLI
npm install -g heroku

# Login
heroku login

# Create app
heroku create ceu-tracking-app

# Add PostgreSQL
heroku addons:create heroku-postgresql:standard-0

# Set environment variables
heroku config:set JWT_SECRET=your-secret-key
heroku config:set AWS_ACCESS_KEY_ID=your_key
heroku config:set AWS_SECRET_ACCESS_KEY=your_secret

# Deploy
git push heroku feature/ceu-tracking-tool:main
```

### AWS EC2
```bash
# 1. Launch EC2 Instance (Ubuntu 20.04)
# 2. Connect via SSH
ssh -i your-key.pem ubuntu@your-instance-ip

# 3. Update system
sudo apt-get update && sudo apt-get upgrade -y

# 4. Install dependencies
sudo apt-get install -y nodejs npm postgresql

# 5. Clone repository
git clone https://github.com/amymillsferguson-debug/jubilant-system.git
cd jubilant-system

# 6. Configure and deploy
# (Follow backend/frontend deployment steps)

# 7. Use PM2 for process management
npm install -g pm2
pm2 start backend/dist/index.js --name "ceu-api"
pm2 save
```

### DigitalOcean
```bash
# 1. Create Droplet (Ubuntu 20.04)
# 2. Connect via SSH
# 3. Follow AWS EC2 steps above
```

---

## Production Checklist

### Security
- [ ] Change all default passwords
- [ ] Enable HTTPS/SSL certificates
- [ ] Set strong JWT_SECRET (32+ characters)
- [ ] Configure CORS for specific domains
- [ ] Enable database backups
- [ ] Set up firewall rules
- [ ] Enable rate limiting on API
- [ ] Use environment variables for secrets
- [ ] Enable audit logging
- [ ] Regular security updates

### Performance
- [ ] Enable database connection pooling
- [ ] Implement caching (Redis optional)
- [ ] Minify & compress frontend assets
- [ ] Enable gzip compression on API
- [ ] Set up CDN for static files
- [ ] Monitor API response times
- [ ] Optimize database queries

### Monitoring & Logging
- [ ] Set up application logging (Winston/Bunyan)
- [ ] Configure error tracking (Sentry optional)
- [ ] Monitor database performance
- [ ] Set up uptime monitoring
- [ ] Configure alerts
- [ ] Regular backup verification
- [ ] Audit log retention policy

### Testing
- [ ] Run full test suite
- [ ] Load testing
- [ ] Security scanning
- [ ] Cross-browser testing
- [ ] Mobile responsiveness testing

### Documentation
- [ ] API documentation complete
- [ ] Database schema documented
- [ ] Deployment guide updated
- [ ] Disaster recovery procedures
- [ ] Runbook for common issues

---

## Troubleshooting

### Backend Won't Start
```bash
# Check port is available
lsof -i :5000

# Kill process using port
kill -9 <PID>

# Check database connection
psql -U postgres -d ceu_tracking -c "SELECT 1;"
```

### Frontend Build Fails
```bash
# Clear cache
rm -rf node_modules package-lock.json
npm install

# Try build again
npm run build
```

### Database Connection Issues
```bash
# Test connection
psql -U ceu_admin -d ceu_tracking -h localhost -p 5432

# Check PostgreSQL service
systemctl status postgresql

# Restart if needed
systemctl restart postgresql
```

### CORS Errors
```bash
# Verify FRONTEND_URL in backend .env matches actual frontend URL
# Check CORS_ORIGIN setting matches browser domain
```

---

## Backup & Recovery

### Database Backup
```bash
# Backup
pg_dump -U ceu_admin -d ceu_tracking > backup.sql

# Restore
psql -U ceu_admin -d ceu_tracking < backup.sql
```

### S3 Backup
```bash
# Sync S3 bucket to local
aws s3 sync s3://ceu-tracking-bucket ./backup-bucket/
```

---

## Support & Maintenance

### Regular Tasks
- [ ] Daily: Check logs for errors
- [ ] Weekly: Verify backups
- [ ] Monthly: Security updates
- [ ] Quarterly: Performance review

### Contact & Resources
- GitHub Issues: https://github.com/amymillsferguson-debug/jubilant-system/issues
- Database Docs: https://www.postgresql.org/docs/
- Node.js Docs: https://nodejs.org/docs/
- React Docs: https://react.dev/

---

## Next Steps

1. **Choose deployment platform** (Heroku, AWS EC2, DigitalOcean, etc.)
2. **Set up monitoring & logging**
3. **Configure automated backups**
4. **Set up CI/CD pipeline** (GitHub Actions, GitLab CI, etc.)
5. **Plan maintenance windows**
6. **Document access procedures**
