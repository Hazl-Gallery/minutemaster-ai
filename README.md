<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# MinuteMaster AI

Real-time meeting transcription and summarization powered by Gemini 2.5 Flash.

View your app in AI Studio: https://ai.studio/apps/drive/1P6_yFCTE_BM_ZuZHu9usX276hk-wLl56

## Run Locally

**Prerequisites:** Node.js

1. Install dependencies:
   ```bash
   npm install
   ```

2. Set the `GEMINI_API_KEY` in `.env.local`:
   ```bash
   echo "GEMINI_API_KEY=your_api_key_here" > .env.local
   ```

3. Run the app:
   ```bash
   npm run dev
   ```

## Docker Deployment

**Prerequisites:** Docker and Docker Compose

### Quick Start

1. **Set up your API key** in `.env` file:
   ```bash
   GEMINI_API_KEY=your_gemini_api_key_here
   ```
   Get your API key from: https://aistudio.google.com/app/apikey

2. **Build and run with Docker Compose:**
   ```bash
   docker-compose up -d
   ```

3. **Access the application:**
   Open your browser and navigate to: http://localhost:3001

4. **Stop the application:**
   ```bash
   docker-compose down
   ```

### Manual Docker Build

If you prefer to build and run manually:

```bash
# Build the image
docker build --build-arg GEMINI_API_KEY=your_api_key_here -t minutemaster-ai .

# Run the container
docker run -d -p 3001:80 --name minutemaster-ai minutemaster-ai

# Stop the container
docker stop minutemaster-ai

# Remove the container
docker rm minutemaster-ai
```

### Environment Variables

- `GEMINI_API_KEY` (required): Your Google Gemini API key for transcription and summarization

### Troubleshooting

- If the container fails to start, check the logs:
  ```bash
  docker-compose logs -f
  ```

- To rebuild the image after changes:
  ```bash
  docker-compose up -d --build
  ```
