# Using open-embryology-sim: a step-by-step guide

This guide is for embryologists, perinatal and neonatal researchers, care
workers, teachers and students who want to use the simulation without knowing
GitHub or the command line. Nothing needs to be installed: every page opens in
your web browser, from files on your own computer, with no account and no
internet connection. It takes about ten minutes the first time.

> **Not for clinical use.** open-embryology-sim is research and teaching
> software that works on synthetic (invented) scenarios. It is not a medical
> device. Biological and clinical validation: NOT_ESTABLISHED. Physical
> validation: UNKNOWN. Nothing it shows should guide the care of a real
> patient. Every page repeats this notice at the top.

Every picture below is taken automatically, in a real browser, from the pages
in this download. If a change to the code would change what a picture shows,
the repository's checks fail until the pictures are taken again, so the
pictures and the pages agree.

## 1. Get it without git (no account needed)

1. Open the project page: <https://github.com/TimeLordRaps/open-embryology-sim>.
2. Click the green **Code** button, then **Download ZIP**.
3. Open your Downloads folder and unzip the file (on Windows: right-click it,
   **Extract All**; on a Mac: double-click it). You get a folder named
   `open-embryology-sim-main`. On Windows, **Extract All** usually puts it
   inside a second folder of the same name
   (`open-embryology-sim-main\open-embryology-sim-main`); open the inner one.
   A second download may be named `open-embryology-sim-main (1)`; it works
   the same.

When version 0.3.0 is released, its release page is planned to offer the
offline teaching pack on its own as one small ZIP as well. Until then, use the
download above: it contains the same pack in its `offline` folder.

## 2. Open it on Windows, Mac or Linux

**Simplest, on any computer:** open the `offline` folder and double-click
`index.html`. It opens in your web browser.

The start files in the main folder do the same thing for you:

| Computer | File to double-click |
|---|---|
| Windows | `Start (Windows).bat`. Windows warns about any downloaded script, in one of two ways. If it shows "Windows protected your PC", click **More info**, then **Run anyway**. If it shows "Open File - Security Warning", click **Run**. A small window opens, says the pack is opening, and closes by itself. |
| Mac | `Start (Mac).command`. macOS blocks a downloaded script the first time: in that first warning, click **Done** (on older macOS, **OK** or **Cancel**), not **Move to Trash**. On macOS 15 or newer, open **System Settings**, then **Privacy & Security**, scroll down and click **Open Anyway** next to the message about this file, then double-click it again. On older macOS, right-click it, choose **Open**, then **Open** again. If macOS asks whether Terminal may access files in your Downloads folder, click **Allow**: it only opens the pack's own page. |
| Linux | Open a terminal in the folder and run `sh start-linux.sh` (this works even if unzipping lost the file's permission to run). |

None of the start files needs Python. Your browser then shows the pack's start
page, which lists every page in the pack:

![The offline teaching pack's start page, which the start file opens in your browser.](docs/tutorial/img/01-pack-index.png)

Each page is one self-contained file. You can copy the whole `offline` folder
to a USB stick or a laptop without internet, and it works the same there. The
pack also holds this guide, with its pictures, as one page: click **Step-by-step
guide, with pictures** on the start page (it is `tutorial.html` in the `offline`
folder). Every page in the pack has an **All pages of the offline teaching
pack** link at the top that brings you back to the start page.

## 3. First example: reference values for one embryo

Click **Reference values for a crown-rump length** on the start page:

![The reference values page before a length is entered.](docs/tutorial/img/02-reference-form.png)

1. Type a crown-rump length in millimetres in the box, for example `30`. Use
   a point for decimals (`30.5`, not `30,5`).
2. Click **Show reference values**.

![Reference values for a crown-rump length of 30 mm.](docs/tutorial/img/03-reference-result.png)

**How to read it** (the numbers are for 30 mm):

- **Gestational age (INTERGROWTH-21st):** 9+5 weeks+days (68.99 days since the
  last menstrual period), from the INTERGROWTH-21st crown-rump length equations
  (Papageorghiou et al. 2014). The **95% range** for the age at this length is
  9+0 to 10+4 weeks+days (63.16 to 74.81 days): where the age of a pregnancy with
  this length falls in the healthy, well-dated reference population. The
  paper gives two SD equations that disagree slightly, so the page also shows
  a wider range that uses the larger of the two. The dating equation covers
  lengths from 15 to 95 mm only; outside that range the page says "No date is
  given" and why, and gives no number. It never extrapolates.
- **Embryonic volume (Rousian et al. 2010):** 2.87 cm³ from the length, and
  3.19 cm³ from the dated age. These are two separate published regressions
  and need not agree. Each is the mean of its regression only, so **no
  interval is given** (class T, below). Each has its own range (2 to 70 mm,
  and 40 to 90 days); outside it the page says so in words.
- **Carnegie stages 13 to 18:** the crown-rump length of fixed embryos at each
  stage (Santos et al., eLife 88584), with the number of embryos measured
  (**n**), a 95% range for one more embryo, and 95% confidence intervals for
  the mean and the SD. The **Embryos measured (n)** column reads, for example,
  "6 of 7": 6 embryos with a recorded length, out of the 7 embryos of that
  stage in the source. n is 3 to 6 per stage, out of 4 to 8 embryos. The last column says whether a
  stage's range for one more embryo holds your length. That is **not a staging
  method**: neighbouring stages overlap, these are fixed specimens (fixation
  shrinks tissue, so they are not ultrasound lengths), and stages 19 to 23 have
  no length source here (UNKNOWN).

## 4. Reading uncertainty

The pages show several kinds of range. They answer different questions:

| Range | What it says | Example here |
|---|---|---|
| **Centile range** or reference range | Where most of a population lies. Not a statement about how sure we are of anything. | The 95% range for the age at a given length. |
| **Confidence interval** (CI) | Where a true mean or SD probably lies, given the sample. Narrows as n grows. | The 95% CI for the mean length at a Carnegie stage. |
| **Prediction band** | Where one new value would fall. Always wider than the CI for the mean. | The 95% range for one more embryo at a stage. |

**Small n.** The Carnegie stage ranges rest on 3 to 6 measured embryos each.
An SD from so few embryos is itself very uncertain, so the intervals are wide
on purpose: with n = 4 (stage 18) the range for one more embryo is about 1.8
times as wide as the naive mean ± 1.96 SD, and with n = 3 (stages 14 and 17)
about 2.5 times as wide (± 4.97 SD instead of ± 1.96 SD). A narrow interval
from a small n would be a defect, not a success. See
[docs/early_crl_bounds.md](docs/early_crl_bounds.md).

**Synthetic and dimensionless.** The exercises (pregnancy timeline, supply
desk, oxygen and flow scenarios and others) use invented cases and, where
stated, dimensionless rates. Their results are numerical identities on those
scenarios, not measurements.

**NOT_ESTABLISHED and UNKNOWN** are statements of status, not errors: no study
has yet established the simulation biologically or clinically
(NOT_ESTABLISHED), and whether its physical rates match real tissue is not
known (UNKNOWN).

**Evidence classes.** Every number with a source carries one of these labels
([docs/grounding_audit.md](docs/grounding_audit.md)):

| Class | Meaning |
|---|---|
| **B** | The source gives a spread and n, so a bound can be derived (for example the Carnegie stage lengths). "B (weak)" marks a known disagreement, as in the two dating SD equations. |
| **T** | A transcribed value with no spread and no n (for example the embryonic volume equations). No interval is shown. |
| **F** | An interval whose width is a floor or an assumption, not sampling. |
| **S** | A scenario range across assumptions. Never a confidence interval. |
| **I** | Invented: a model choice with no external source. |
| **N** | A numerical solver or precision gate, checked by convergence or residual tests. |

T, F, S and I quantities are never presented as confidence intervals.

## 5. A short tour of the exercises

All of these use fictional cases. Open them from the pack's start page.

**Pregnancy timeline:** visit-by-visit fictional pregnancies, with how the
forecast's uncertainty changes as visits are added.

![The pregnancy timeline exercise (fictional cases).](docs/tutorial/img/04-pregnancy-timeline.png)

**Serial growth laboratory:** repeated growth measurements of fictional
pregnancies and how their trajectories compare.

![The serial growth laboratory (fictional cases).](docs/tutorial/img/05-serial-growth.png)

**Oxygen uptake at term:** a term oxygen-uptake scenario with synthetic rates,
next to the published studies it starts from.

![Oxygen uptake at term (synthetic rates).](docs/tutorial/img/06-term-oxygen.png)

Others in the pack: the neonatal supply exercise (the supply desk), the surge
exercise, the forecast laboratory, review access, shared capacity, umbilical
flow by week, the research sandbox, result timing, section sampling, label
sections, kidney development and organ proportions (and the atlas viewer and
anatomy studio, below). A few larger exercises
are only in the full download's `pages` folder; links to them work when you
open the pack from inside that download.

## 6. The atlas viewer and licensed atlas data

The anatomy pages can show real embryo reconstructions, but **no atlas file is
included** in this repository, and none ever will be. The de Bakker et al.
(2016) 3D atlas reconstructions are licensed CC BY-NC-ND 4.0 (non-commercial,
no derivatives), so you download them yourself from the atlas's own site and
open them from your own computer. Nothing you open is uploaded anywhere: the
page reads the file inside your browser. [anatomy_sources.md](anatomy_sources.md)
explains where the files come from, their terms, and which ones each page
reads.

Some numbers that the atlas pages, the brain atlas page, the repeat
measurement exercise and the flow comparison use are **not included** either,
because their licences do not clearly allow sharing them. Those panels say so
in a short notice. If you use the command line, `python -B build_local_data.py`
builds them on your own computer from the original sources (see
[docs/obtaining_data.md](docs/obtaining_data.md)); everything else works
without them.

**Atlas viewer** (Carnegie stages 13, 18 and 23, in one reference frame). With
no file loaded it shows what it needs: the three original label files (`.am`)
of specimens 836, 6524 and 9226 (stages 13, 18 and 23), chosen **together**.
Click the file button under "Choose all three original Amira label files"
(**Choose Files** or **Browse…**, depending on the browser), then select all
three files in the window that opens (hold
**Ctrl**, or **Cmd** on a Mac, while you click each one) and click **Open**.
Choosing one or two at a time gives "Choose exactly three label files
together." The **Release files** button removes the loaded files from the page.

![The atlas viewer with no atlas file loaded (none is included).](docs/tutorial/img/07-atlas-viewer.png)

**Anatomy studio.** Without any atlas file, it has a synthetic section replay:
two invented stacks with identical end faces, to show when sampled sections can
establish or rule out a continuous path.

![The anatomy studio's synthetic section replay (invented shapes).](docs/tutorial/img/08-anatomy-synthetic-replay.png)

## 7. The bridge to open-perinatal-sim

The sibling project [open-perinatal-sim](https://github.com/TimeLordRaps/open-perinatal-sim)
covers later pregnancy (growth charts and scan series). To use the two
together, download both projects as ZIP files (step 1) and unzip them **side by
side** in the same place, not one inside the other, for example
`Downloads/open-embryology-sim-main` and `Downloads/open-perinatal-sim-main`.

They connect in two separate ways.

**Dating a crown-rump length.** The perinatal program's **From the embryo sim**
tab, or its command `perinatal.py bridge --crl 30`, dates a crown-rump length
with the same INTERGROWTH-21st equation as this project, so both give the same
date (30 mm is 68.99 days in both; the projects' checks confirm it).

**Starting from a stage record.** The perinatal command
`perinatal.py from-embryo` starts its fetal growth model from a handoff record:
a small file that describes one Carnegie stage, with the stage's printed age
range, length range and milestone flags. When this folder sits beside
open-perinatal-sim, the perinatal program runs this project's
`src/handoff_record.py` (in versions that have it) to write the record; it can
also read a saved record file given with `--record`. It starts its fetal model
at 9+0 weeks or at the start of the record's printed age range, whichever is
later, and carries the record's age range, the gap before 9+0 weeks, the
milestones and the disclosures along unchanged. If this folder has no
`src/handoff_record.py`, it starts at 9+0 weeks and says so.

The record describes a stage, not one embryo: its age range is the range
printed for that stage, and the record itself says it gives no age for any
individual embryo.

The perinatal program needs Python; its own
[TUTORIAL.md](https://github.com/TimeLordRaps/open-perinatal-sim/blob/main/TUTORIAL.md)
explains how to start it.

## 8. If something goes wrong

| What you see | What to do |
|---|---|
| "This file is still inside the ZIP" in a small window (Windows) | The start file was opened from inside the ZIP, where the pack cannot be reached. Close the window, right-click the ZIP, choose **Extract All** (step 1), then open the extracted folder and double-click `Start (Windows).bat` there. |
| "offline/index.html was not found next to this file" (Mac or Linux) | The start file was copied or unzipped without the rest of the folder. Unzip the whole download (step 1) and start it from the unzipped folder. |
| Windows shows "Windows protected your PC" or "Open File - Security Warning" | See step 2: click **More info**, then **Run anyway**; or click **Run**. Or open `offline\index.html` directly. |
| The Mac says the file "cannot be opened" or "Apple could not verify" it | See step 2: on macOS 15 or newer, **System Settings**, **Privacy & Security**, **Open Anyway**; on older macOS, right-click `Start (Mac).command`, choose **Open**, then **Open** again. Or open `offline/index.html` directly. |
| The window flashes and closes at once (Windows), and no page opens | Open the `offline` folder and double-click `index.html`. An older copy of `Start (Windows).bat` did this when the folder name had a bracket in it, as in `open-embryology-sim-main (1)` from a second download; download the current version (step 1), or rename the folder to remove ` (1)`. (When the pack does open, the window closing after a few seconds is normal.) |
| "No browser opener was found" (Linux) | Open `offline/index.html` from your browser's File menu, or run `BROWSER=firefox sh start-linux.sh`. Several browsers can be listed with colons (`BROWSER=firefox:chromium`); each is tried in turn. |
| "Choose exactly three label files together." (atlas viewer) | Choose the three label files of specimens 836, 6524 and 9226 in one go: hold **Ctrl** (or **Cmd** on a Mac) and click each of them in the file window, then **Open** (step 6). |
| "… not included …" or "not supplied" in a panel | Those values are not shared with this repository (step 6). The rest of the page works; command-line users can build them with `python -B build_local_data.py`. |
| "Use a point for decimals" | Type `30.5`, not `30,5`. |
| "No date is given", "No volume from length" or "No volume from age" | The length or the dated age is outside the range the published equation covers; the message names the range. The page does not extrapolate. |
| "The stage 13 to 18 table has not been generated in this copy" | Your copy is a development version taken before the table was computed. Download the current version (step 1). |
| A link opens a GitHub page or needs the internet | Links to source files and documents go to the repository online. Everything else works offline. |
| A page looks empty or stuck | Use a current Chrome, Edge, Firefox or Safari, and reload the page. Some exercises compute for a few seconds first. |

## 9. For command-line users

Everything above works without these. The repository's own checks need Python
3.10 or newer and a current Node.js (the repository's CI uses Node.js 24). On a Mac or Linux type `python3` where
these say `python`; in Windows PowerShell type them as shown:

```
python -B tests/run_suite.py --offline     # every check that needs no browser or network
python -B tests/reference_values_test.py   # the reference page against the Python (scipy optional)
node tests/reference_page_test.js          # the reference page's values, refusals and escaping
python -B offline_bundle.py --check        # is the offline pack current?
python -B tools/tutorial_shots.py check    # do the pictures above match the pages?
```

See [README.md](README.md) for the full description, sources and limits.
