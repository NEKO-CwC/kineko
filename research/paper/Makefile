all: main.pdf
main.pdf: main.tex sections/*.tex tables/*.tex figures/*.dat *.bib
	tectonic -X compile main.tex
figures: ../analysis/timeline.mjs ../kernel/*.js
	node ../analysis/timeline.mjs
tables: ../datasets/*.json ../analysis/build.py
	python3 -I ../analysis/build.py
.PHONY: all tables figures
