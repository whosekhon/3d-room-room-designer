// Create this file in your project root
const axios = require('axios');

async function testOllama() {
  console.log("🧪 Testing Ollama connection...\n");
  
  try {
    // Test connection
    console.log("1. Checking if Ollama is running...");
    const tags = await axios.get('http://localhost:11434/api/tags');
    console.log("✅ Ollama is running!");
    console.log("   Available models:", tags.data.models.map(m => m.name).join(', '));
    
    // Test model
    console.log("\n2. Testing llama2 model...");
    const response = await axios.post('http://localhost:11434/api/generate', {
      model: 'llama2',
      prompt: 'Return JSON: {"test": "success", "furniture": [{"type": "table", "position": [0,0,0]}]}',
      stream: false
    });
    
    console.log("✅ Model responds!");
    console.log("   Response:", response.data.response.substring(0, 100) + "...");
    
    // Test interior design prompt
    console.log("\n3. Testing design prompt...");
    const designResponse = await axios.post('http://localhost:11434/api/generate', {
      model: 'llama2',
      prompt: 'Design a room: Return JSON with furniture array. Each item: type, position[x,y,z], dimensions.',
      stream: false
    });
    
    console.log("✅ Design prompt works!");
    console.log("   First 150 chars:", designResponse.data.response.substring(0, 150) + "...");
    
    console.log("\n🎉 All tests passed! Your AI should work now.");
    
  } catch (error) {
    console.error("\n❌ Test failed!");
    console.error("   Error:", error.message);
    
    if (error.code === 'ECONNREFUSED') {
      console.log("\n💡 Solution: Start Ollama in a new terminal:");
      console.log("   ollama serve");
      console.log("\n   Then pull the model:");
      console.log("   ollama pull llama2");
    } else if (error.response) {
      console.log("   Status:", error.response.status);
      console.log("   Data:", error.response.data);
    }
  }
}

testOllama();