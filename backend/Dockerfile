# Use Node.js 20 Alpine for fast, lightweight Railway builds
FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install production dependencies (npm install handles lockfile sync if compression was added)
RUN npm install --omit=dev

# Copy source code
COPY src/ ./src/

# Expose port (Railway overrides via $PORT)
EXPOSE 5000

# Start the server
CMD ["node", "src/server.js"]
