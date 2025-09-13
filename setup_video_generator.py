#!/usr/bin/env python3
"""
Setup script for video generator dependencies
"""

import subprocess
import sys
import os

def install_manim():
    """Install Manim and its dependencies"""
    try:
        # Check if manim is already installed
        subprocess.check_call([sys.executable, "-c", "import manim"])
        print("Manim is already installed.")
        return True
    except subprocess.CalledProcessError:
        pass
    
    try:
        # Install manim from requirements.txt
        print("Installing Manim...")
        subprocess.check_call([sys.executable, "-m", "pip", "install", "-r", "requirements.txt"])
        print("Manim installation completed successfully.")
        return True
    except subprocess.CalledProcessError as e:
        print(f"Error installing Manim: {e}")
        return False

def test_manim():
    """Test if Manim is working correctly"""
    try:
        # Create a simple test script
        test_script = """
from manim import *

class TestScene(Scene):
    def construct(self):
        text = Text("Manim is working!")
        self.play(Write(text))
        self.wait(1)
"""
        with open("test_manim.py", "w") as f:
            f.write(test_script)
        
        # Try to render the test script
        print("Testing Manim installation...")
        subprocess.check_call([
            sys.executable, "-m", "manim", 
            "-ql",  # low quality
            "--format", "mp4",
            "--media_dir", ".",
            "test_manim.py",
            "TestScene"
        ])
        
        # Clean up
        if os.path.exists("test_manim.py"):
            os.remove("test_manim.py")
            
        print("Manim test completed successfully!")
        return True
    except subprocess.CalledProcessError as e:
        print(f"Error testing Manim: {e}")
        return False

def main():
    print("Setting up video generator dependencies...")
    
    if not install_manim():
        print("Failed to install Manim. Please install it manually.")
        return 1
    
    if not test_manim():
        print("Manim installation test failed. Please check your installation.")
        return 1
    
    print("\nSetup completed successfully!")
    print("\nTo use the video generator:")
    print("1. Make sure you have the required dependencies installed")
    print("2. Run the video generator with: python video_generator.py --help")
    print("3. Or integrate it with the web application")
    
    return 0

if __name__ == "__main__":
    sys.exit(main())
