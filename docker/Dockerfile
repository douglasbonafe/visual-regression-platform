# Visual Regression Platform — Dockerfile
# Uses the official Playwright image to guarantee consistent rendering
# across developer machines and CI environments.

FROM mcr.microsoft.com/playwright:v1.44.0-jammy

WORKDIR /app

# Install deps first (cache layer)
COPY package.json package-lock.json* ./
RUN npm ci

# Copy source
COPY . .

# Default command runs the full test suite
CMD ["npm", "run", "test:ci"]
