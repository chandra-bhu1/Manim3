#!/usr/bin/env python3
"""
Video Generator for Manim Scripts

This script watches for generated Manim scripts and renders them into videos.
It can be run as a standalone service or triggered manually.
"""

import os
import sys
import subprocess
import json
import time
from pathlib import Path
from typing import List, Dict
import argparse
import logging
import shutil

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Configuration
MANIM_SCRIPTS_DIR = "manim_scripts"
RENDERED_VIDEOS_DIR = "rendered_videos"
MANIM_QUALITY = "low_quality"  # Options: "low_quality", "medium_quality", "high_quality", "production_quality"

def ensure_directories():
    """Ensure required directories exist"""
    Path(MANIM_SCRIPTS_DIR).mkdir(exist_ok=True)
    Path(RENDERED_VIDEOS_DIR).mkdir(exist_ok=True)

def find_manim_scripts() -> List[Path]:
    """Find all Manim Python scripts in the scripts directory"""
    scripts_dir = Path(MANIM_SCRIPTS_DIR)
    return list(scripts_dir.glob("*.py"))

def render_script(script_path: Path) -> Dict[str, str]:
    """
    Render a Manim script to video
    
    Args:
        script_path: Path to the Manim Python script
        
    Returns:
        Dictionary with rendering result information
    """
    try:
        # Extract the filename without extension
        script_name = script_path.stem
        
        # Define output path
        video_filename = f"{script_name}.mp4"
        video_path = Path(RENDERED_VIDEOS_DIR) / video_filename
        
        # Check if video already exists
        if video_path.exists():
            logger.info(f"Video already exists: {video_filename}")
            return {
                "status": "skipped",
                "script": str(script_path),
                "video": str(video_path),
                "message": "Video already exists"
            }
        
        # Build the Manim command with correct CLI arguments
        quality_map = {
            "low_quality": "l",
            "medium_quality": "m",
            "high_quality": "h",
            "production_quality": "p"
        }
        quality_flag = quality_map.get(MANIM_QUALITY, "l")
        
        cmd = [
            "manim",
            f"-q{quality_flag}",
            "-o", script_name,  # Output filename without extension
            str(script_path),
            "StepVisualization"  # This should match the class name in the generated scripts
        ]
        
        logger.info(f"Rendering {script_path}...")
        logger.info(f"Command: {' '.join(cmd)}")
        
        # Execute the command
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=300  # 5 minute timeout
        )
        
        if result.returncode == 0:
            # Find the rendered video in Manim's default location and copy it to our target directory
            # Manim saves videos in media/videos/{script_name}/480p15/{script_name}.mp4 by default
            default_video_path = Path("media") / "videos" / script_name / "480p15" / f"{script_name}.mp4"
            
            if default_video_path.exists():
                # Copy the video to our target directory
                import shutil
                shutil.copy2(default_video_path, video_path)
                logger.info(f"Successfully rendered and copied: {video_filename}")
                return {
                    "status": "success",
                    "script": str(script_path),
                    "video": str(video_path),
                    "message": "Rendering completed successfully"
                }
            else:
                logger.error(f"Manim command succeeded but video not found at expected location: {default_video_path}")
                return {
                    "status": "error",
                    "script": str(script_path),
                    "stdout": result.stdout,
                    "stderr": result.stderr,
                    "message": f"Manim command succeeded but video not found at expected location: {default_video_path}"
                }
        else:
            logger.error(f"Manim rendering failed for {script_path}")
            logger.error(f"STDOUT: {result.stdout}")
            logger.error(f"STDERR: {result.stderr}")
            
            # Check if the error is related to missing LaTeX
            error_output = result.stderr.lower()
            if "latex" in error_output and ("not recognized" in error_output or "not found" in error_output):
                error_message = "LaTeX installation not found. Please install a LaTeX distribution (e.g., MiKTeX for Windows) and ensure it's in your system PATH."
            else:
                error_message = f"Manim rendering failed"
            
            return {
                "status": "error",
                "script": str(script_path),
                "stdout": result.stdout,
                "stderr": result.stderr,
                "message": error_message
            }
            
    except subprocess.TimeoutExpired:
        logger.error(f"Rendering timeout for {script_path}")
        return {
            "status": "error",
            "script": str(script_path),
            "message": "Rendering timeout expired"
        }
    except Exception as e:
        logger.error(f"Error rendering {script_path}: {str(e)}")
        return {
            "status": "error",
            "script": str(script_path),
            "message": f"Error during rendering: {str(e)}"
        }

def render_all_scripts() -> List[Dict]:
    """Render all available Manim scripts"""
    ensure_directories()
    scripts = find_manim_scripts()
    
    if not scripts:
        logger.info("No Manim scripts found to render")
        return []
    
    logger.info(f"Found {len(scripts)} scripts to render")
    
    results = []
    for script in scripts:
        result = render_script(script)
        results.append(result)
        
        # Add a small delay between renders to prevent system overload
        if result["status"] == "success":
            time.sleep(1)
    
    return results

def watch_and_render(interval: int = 30):
    """
    Watch for new scripts and render them automatically
    
    Args:
        interval: Check interval in seconds
    """
    logger.info(f"Starting watch mode - checking every {interval} seconds")
    logger.info("Press Ctrl+C to stop")
    
    processed_scripts = set()
    
    try:
        while True:
            scripts = find_manim_scripts()
            new_scripts = [s for s in scripts if s not in processed_scripts]
            
            if new_scripts:
                logger.info(f"Found {len(new_scripts)} new scripts to render")
                for script in new_scripts:
                    result = render_script(script)
                    if result["status"] in ["success", "skipped"]:
                        processed_scripts.add(script)
                    logger.info(f"Result: {result['status']} - {result.get('message', '')}")
            
            time.sleep(interval)
            
    except KeyboardInterrupt:
        logger.info("Watch mode stopped by user")

def main():
    parser = argparse.ArgumentParser(description="Manim Video Generator")
    parser.add_argument(
        "--watch", 
        action="store_true",
        help="Watch for new scripts and render automatically"
    )
    parser.add_argument(
        "--interval", 
        type=int, 
        default=30,
        help="Watch interval in seconds (default: 30)"
    )
    parser.add_argument(
        "--render-all",
        action="store_true",
        help="Render all available scripts"
    )
    parser.add_argument(
        "--quality",
        choices=["low", "medium", "high", "production"],
        default="low",
        help="Rendering quality (default: low)"
    )
    
    args = parser.parse_args()
    
    # Set quality
    global MANIM_QUALITY
    quality_map = {
        "low": "low_quality",
        "medium": "medium_quality",
        "high": "high_quality",
        "production": "production_quality"
    }
    MANIM_QUALITY = quality_map[args.quality]
    
    if args.watch:
        watch_and_render(args.interval)
    elif args.render_all:
        results = render_all_scripts()
        print(json.dumps(results, indent=2))
    else:
        # Render all by default if no specific action is specified
        results = render_all_scripts()
        print(json.dumps(results, indent=2))

if __name__ == "__main__":
    main()