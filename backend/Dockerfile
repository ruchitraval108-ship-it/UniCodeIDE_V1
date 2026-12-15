# Use Node.js 20 Alpine with core compilers/runtimes for Railway fallback execution
FROM node:20-alpine

# Install Python 3 (includes sqlite3), C/C++ (gcc/g++), Java 17 JDK, and bash
RUN apk add --no-cache \
    python3 \
    gcc \
    g++ \
    musl-dev \
    openjdk17-jdk \
    bash

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install production dependencies
RUN npm install --omit=dev

# Copy source code
COPY src/ ./src/

# Expose port (Railway overrides via $PORT)
EXPOSE 5000

# Start the server
CMD ["node", "src/server.js"]
