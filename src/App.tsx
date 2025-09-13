import React, { useState } from 'react';
import { 
  Paperclip, 
  Settings, 
  Menu, 
  Maximize2, 
  Plus,
  ArrowUp,
  Check,
  Clock,
  Atom
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

function App() {
  const [selectedModel, setSelectedModel] = useState('v1.5');
  const [showModelSelector, setShowModelSelector] = useState(false);
  const [message, setMessage] = useState('');
  const [attachedImage, setAttachedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const navigate = useNavigate();

  const models = [
    { id: 'v1.5', name: 'v1.5 Beta', available: true, selected: true },
    { id: 'v2', name: 'v2', available: false, selected: false }
  ];

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      // Validate file type
      if (!file.type.startsWith('image/')) {
        alert('Please select an image file');
        return;
      }
      
      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        alert('Image size must be less than 10MB');
        return;
      }

      setAttachedImage(file);
      
      // Create preview
      const reader = new FileReader();
      reader.onload = (e) => {
        setImagePreview(e.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const removeAttachedImage = () => {
    setAttachedImage(null);
    setImagePreview(null);
    // Reset file input
    const fileInput = document.getElementById('file-upload') as HTMLInputElement;
    if (fileInput) fileInput.value = '';
  };

  const handleSubmit = async () => {
    if (!message.trim() && !attachedImage) return;

    try {
      const formData = new FormData();
      formData.append('message', message);
      formData.append('model', selectedModel);
      
      if (attachedImage) {
        formData.append('image', attachedImage);
      }

      // Get backend URL from environment variables
      const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:8080";
      
      // Send the image to the backend for processing
      const response = await fetch(`${BACKEND_URL}/chain`, {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        const result = await response.json();
        console.log('API Response:', result);
        
        // Clear form after successful submission
        setMessage('');
        removeAttachedImage();

        // Navigate to Chat Thread Page with the request ID
        navigate('/chat', { state: { message, imagePreview, requestId: result.request_id } });

      } else {
        const errorData = await response.json();
        console.error('API Error:', errorData.detail || response.statusText);
        // Navigate to chat page even on error to show the error message
        navigate('/chat', { state: { message, imagePreview, error: errorData.detail || response.statusText } });
      }
    } catch (error) {
      console.error('Network Error:', error);
      // Navigate to chat page even on network error
      navigate('/chat', { state: { message, imagePreview, error: 'Network Error: ' + (error as Error).message } });
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-black via-gray-900 to-black text-white">
      {/* Header */}
      <header className="flex items-center justify-between p-4 border-b border-gray-700/50">
        <div className="flex items-center space-x-3">
          <button className="p-2 hover:bg-gray-800/50 rounded-lg transition-colors">
            <Menu size={20} />
          </button>
          <h1 className="text-lg font-medium">Project Stealth</h1>
        </div>
        
        <div className="flex items-center space-x-3">
          <button className="bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 hover:from-blue-600 hover:via-purple-600 hover:to-pink-600 text-white px-4 py-2 rounded-lg font-medium transition-all duration-200 flex items-center space-x-2 shadow-lg hover:shadow-xl">
            <Atom size={16} />
            <span>Join v2 Waitlist</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-0 min-h-[calc(100vh-80px)]">
        <div className="max-w-4xl w-full -mt-18">
          {/* Title */}
          <div className="text-center mb-8 -mt-60">
            <h2 className="text-4xl md:text-5xl font-semibold mb-4 bg-gradient-to-r from-white to-gray-300 bg-clip-text text-transparent leading-tight pb-3">
              What are we solving today?
            </h2>
          </div>

          {/* Chat Input Container */}
          <div className="relative max-w-5xl mx-auto mt-30">
            {/* Image Preview */}
            {imagePreview && (
              <div className="mb-4 relative inline-block">
                <div className="relative bg-gray-800/80 backdrop-blur-sm rounded-lg border border-gray-600/50 p-2">
                  <img 
                    src={imagePreview} 
                    alt="Attached image" 
                    className="max-w-xs max-h-32 rounded object-cover"
                  />
                  <button
                    onClick={removeAttachedImage}
                    className="absolute -top-2 -right-2 bg-red-500 hover:bg-red-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm transition-colors"
                  >
                    ×
                  </button>
                </div>
              </div>
            )}

            {/* Input Area */}
            <div className="relative">
              <div className="bg-gray-800/80 backdrop-blur-sm rounded-2xl border border-gray-600/50 shadow-2xl">
                <div className="flex items-end p-4 space-x-3">
                  {/* File Upload */}
                  <div className="flex-shrink-0">
                    <input
                      type="file"
                      id="file-upload"
                      accept="image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <label
                      htmlFor="file-upload"
                      className={`flex items-center justify-center w-10 h-10 rounded-lg cursor-pointer transition-colors ${
                        attachedImage 
                          ? 'bg-blue-600/50 hover:bg-blue-500/50' 
                          : 'bg-gray-700/50 hover:bg-gray-600/50'
                      }`}
                    >
                      <Paperclip size={18} className={attachedImage ? 'text-blue-300' : ''} />
                    </label>
                  </div>

                  {/* Text Input */}
                  <div className="flex-1">
                    <textarea
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Ask anything..."
                      className="w-full bg-transparent text-white placeholder-gray-400 resize-none focus:outline-none min-h-[24px] max-h-32"
                      rows={1}
                      onInput={(e) => {
                        const target = e.target as HTMLTextAreaElement;
                        target.style.height = 'auto';
                        target.style.height = target.scrollHeight + 'px';
                      }}
                    />
                  </div>

                  {/* Voice Input */}
                  {/* Model Selector */}
                  <div className="flex-shrink-0 relative">
                    <button
                      onClick={() => setShowModelSelector(!showModelSelector)}
                      className="flex items-center justify-center w-10 h-10 bg-gray-700/50 hover:bg-gray-600/50 rounded-lg transition-colors"
                    >
                      <Settings size={18} />
                    </button>

                    {showModelSelector && (
                      <div className="absolute top-full mt-2 right-0 bg-gray-800/95 backdrop-blur-sm rounded-lg border border-gray-600/50 shadow-xl min-w-48 z-20">
                        <div className="p-3 border-b border-gray-600/50">
                          <h3 className="font-medium text-sm text-gray-300">Select Model</h3>
                        </div>
                        <div className="p-2">
                          {models.map((model) => (
                            <button
                              key={model.id}
                              onClick={() => {
                                if (model.available) {
                                  setSelectedModel(model.id);
                                  setShowModelSelector(false);
                                }
                              }}
                              className={`w-full flex items-center justify-between p-3 rounded-lg transition-colors ${
                                model.available 
                                  ? 'hover:bg-gray-700/50' 
                                  : 'opacity-50 cursor-not-allowed'
                              }`}
                            >
                              <div className="flex items-center space-x-2">
                                {model.id === 'v2' ? (
                                  <div className="w-4 h-4 flex items-center justify-center">
                                    <Atom size={16} style={{
                                      background: 'linear-gradient(45deg, #60a5fa, #f472b6)',
                                      WebkitBackgroundClip: 'text',
                                      WebkitTextFillColor: 'transparent',
                                      backgroundClip: 'text'
                                    }} />
                                  </div>
                                ) : (
                                  <div className="w-4 h-4 flex items-center justify-center">
                                    <div className={`w-2 h-2 rounded-full ${
                                      model.selected ? 'bg-green-500' : 'bg-gray-600'
                                    }`} />
                                  </div>
                                )}
                                <span className="text-sm font-bold text-white">
                                  {model.name}
                                </span>
                              </div>
                              <div className="flex items-center space-x-2">
                                {!model.available && (
                                  <div className="flex items-center text-xs">
                                    <span className={model.id === 'v2' ? 'font-medium' : 'text-gray-400'} style={model.id === 'v2' ? {
                                      background: 'linear-gradient(45deg, #60a5fa, #f472b6)',
                                      WebkitBackgroundClip: 'text',
                                      WebkitTextFillColor: 'transparent',
                                      backgroundClip: 'text'
                                    } : {}}>
                                      Coming Soon{model.id === 'v2' ? '...' : ''}
                                    </span>
                                  </div>
                                )}
                                {model.selected && model.available && (
                                  <Check size={14} className="text-green-500" />
                                )}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Send Button */}
                  <button 
                    onClick={handleSubmit}
                    className={`flex-shrink-0 flex items-center justify-center w-10 h-10 rounded-lg transition-colors ${
                      message.trim() || attachedImage
                        ? 'bg-white text-black hover:bg-gray-200' 
                        : 'bg-gray-700/50 text-gray-400 cursor-not-allowed'
                    }`}
                    disabled={!message.trim() && !attachedImage}
                  >
                    <ArrowUp size={18} />
                  </button>
                </div>
              </div>

              {/* Model Indicator */}
              <div className="absolute -bottom-8 left-4 flex items-center space-x-2 text-xs text-gray-500">
                <div className="w-2 h-2 rounded-full bg-green-500" />
                <span>Using {selectedModel} Beta</span>
              </div>
            </div>
          </div>
        </div>
      </main>

    </div>
  );
}

export default App;
