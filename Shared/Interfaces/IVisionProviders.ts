export interface IVisionAnalyzer {
    // Takes in some image data and returns a textual description of what it sees.
    analyzeImage(imageBuffer: any): Promise<string>;
}
