from manim import *

class StepVisualization(Scene):
    def construct(self):
        # Title
        title = Text("Sample Manim Animation").scale(0.8)
        title.to_edge(UP)
        self.play(Write(title))
        self.wait(1)
        
        # Math equation
        equation = MathTex(r"e^{i\pi} + 1 = 0").scale(1.5)
        equation.move_to(ORIGIN)
        self.play(Transform(title, equation))
        self.wait(2)
        
        # Circle animation
        circle = Circle(radius=1, color=BLUE)
        circle.move_to(DOWN)
        self.play(Create(circle))
        self.play(circle.animate.set_color(YELLOW))
        self.wait(1)
        
        # Final text
        final_text = Text("Video Generation Working!").scale(0.7)
        final_text.next_to(circle, DOWN)
        self.play(Write(final_text))
        self.wait(2)