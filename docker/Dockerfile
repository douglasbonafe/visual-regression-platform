# Runs the suite in the same image CI uses, so screenshots match the baselines.
FROM mcr.microsoft.com/playwright:v1.61.0-noble

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

CMD ["npm", "test"]
