require('esbuild').buildSync({entryPoints:['chart-adapter.js'],bundle:true,minify:true,format:'iife',outfile:'chart.bundle.js',legalComments:'linked'});
