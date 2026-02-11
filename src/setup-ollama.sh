#!/bin/bash
echo "🚀 Setting up Ollama for Interior Design AI..."

# Check if Ollama is installed
if ! command -v ollama &> /dev/null; then
    echo "📦 Installing Ollama..."
    
    # For macOS
    if [[ "$OSTYPE" == "darwin"* ]]; then
        brew install ollama
    # For Linux
    elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
        curl -fsSL https://ollama.com/install.sh | sh
    else
        echo "❌ Unsupported OS. Please install Ollama manually from https://ollama.com"
        exit 1
    fi
fi

echo "✅ Ollama installed"

# Start Ollama in background
echo "🚀 Starting Ollama server..."
ollama serve &
OLLAMA_PID=$!

# Wait for server to start
sleep 5

echo "📥 Downloading llama2 model..."
ollama pull llama2

echo "✅ Setup complete!"
echo ""
echo "📝 To use the AI Assistant:"
echo "   1. Keep this terminal running (Ollama server)"
echo "   2. Open another terminal for your React app"
echo "   3. Run: npm start"
echo ""
echo "🧪 Test with: node ollama-test.js"
echo ""
echo "Press Ctrl+C to stop Ollama server"

# Keep script running
wait $OLLAMA_PID