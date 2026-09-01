import { GeminiProvider } from "../Plugins/LLM/GeminiProvider.js";

async function runTests() {
    console.log("=== June AI: Live Gemini Provider Test ===\n");
    const apiKey = process.env.GEMINI_API_KEY;
    
    if (!apiKey) {
        console.error("❌ No GEMINI_API_KEY found in environment!");
        process.exit(1);
    }

    const provider = new GeminiProvider(apiKey, "gemini-3.5-flash");
    
    console.log(`[Test] Initializing provider: ${provider.name}`);

    // Test 1: Basic Conversational Response (English)
    try {
        console.log("\n--- Test 1: Basic English ---");
        const msg = "Hello! Who are you?";
        console.log(`User: ${msg}`);
        const response = await provider.generateResponse([
            { role: "system", content: "You are June, a concise AI assistant." },
            { role: "user", content: msg }
        ]);
        console.log(`June: ${response}`);
    } catch (e: any) {
        console.error(`❌ Test 1 Failed: ${e.message}`);
    }

    // Test 2: Hinglish/Hindi
    try {
        console.log("\n--- Test 2: Hinglish/Hindi ---");
        const msg = "Aaj mausam kaisa hai aur tum kya kar rahi ho?";
        console.log(`User: ${msg}`);
        const response = await provider.generateResponse([
            { role: "system", content: "You are June, an AI assistant who speaks Hinglish." },
            { role: "user", content: msg }
        ]);
        console.log(`June: ${response}`);
    } catch (e: any) {
        console.error(`❌ Test 2 Failed: ${e.message}`);
    }

    // Test 3: Structured Decision
    try {
        console.log("\n--- Test 3: Structured Output ---");
        const msg = "please open up Spotify and play some Arijit Singh";
        console.log(`User: ${msg}`);
        
        const schema = {
            type: "object",
            properties: {
                intent: { type: "string" },
                appName: { type: "string" },
                artist: { type: "string" }
            },
            required: ["intent", "appName"]
        };

        const response = await provider.generateStructuredDecision<any>([
            { role: "user", content: msg }
        ], schema);
        
        console.log(`Parsed Object:`, JSON.stringify(response, null, 2));
    } catch (e: any) {
        console.error(`❌ Test 3 Failed: ${e.message}`);
    }
}

runTests();
