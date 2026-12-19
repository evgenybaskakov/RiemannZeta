# Riemann zeta plotter

Interactive HTML/JavaScript plots of the Riemann zeta function.

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8765
```

Then visit http://localhost:8765

## Views

- **Complex path**: ζ(σ + it) as a curve in the complex plane. Default is the critical line σ = ½, matching the classic spiral that crosses the origin at the nontrivial zeros.
- **Magnitude**: |ζ(σ + it)| versus t.
- **Real & imaginary**: Re ζ and Im ζ versus t.
- **Hardy Z(t)**: the real-valued function whose zeros are the critical-line zeros of ζ.
- **Domain coloring**: ζ(s) over a region of the complex plane.
- **3D real part** and **3D imaginary part**: surfaces of Re ζ(s) and Im ζ(s) over a chosen fragment of the complex plane. Set Minimum/Maximum Re(s) and Im(s), including negative limits, then drag to rotate or scroll to zoom. The σ and t controls are hidden on these tabs.

Type any real value for σ, and any minimum/maximum t, including negative t and heights well above 110. The Current t slider moves between those bounds. Increase Steps if the curve looks jagged at large t.

ζ(s) is evaluated with the Euler–Maclaurin formula, the functional equation farther into the left half-plane, and the Riemann–Siegel formula on the critical line at large height.
