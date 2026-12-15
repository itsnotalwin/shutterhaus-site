---
name: Shutterhaus Visuals
description: Photograph-led editorial design for Gauteng’s on-location photography portfolio.
colors:
  ink: "#202020"
  paper: "#f6f6f6"
  charcoal: "#414141"
  grey: "#606060"
  line: "#d3d3d3"
  wash: "#e9e9e9"
  deep: "#252525"
  field-border: "#757575"
  white: "#fff"
  viewer-backdrop: "#0c0c0c"
typography:
  display:
    fontFamily: "Instrument Serif, Georgia, serif"
    fontSize: "clamp(46px, 6.4vw, 96px)"
    fontWeight: 400
    lineHeight: 0.94
    letterSpacing: "-.025em"
  headline:
    fontFamily: "Instrument Serif, Georgia, serif"
    fontSize: "clamp(60px, 7vw, 96px)"
    fontWeight: 400
    lineHeight: 0.96
    letterSpacing: "-.023em"
  title:
    fontFamily: "Instrument Serif, Georgia, serif"
    fontSize: "clamp(34px, 3vw, 48px)"
    fontWeight: 400
    lineHeight: 0.96
    letterSpacing: "-.023em"
  body:
    fontFamily: 'Montserrat, "Helvetica Neue", Arial, sans-serif'
    fontSize: "15px"
    fontWeight: 450
    lineHeight: 1.6
  button:
    fontFamily: 'Montserrat, "Helvetica Neue", Arial, sans-serif'
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.5
    letterSpacing: ".01em"
  field:
    fontFamily: 'Montserrat, "Helvetica Neue", Arial, sans-serif'
    fontSize: "16px"
    fontWeight: 450
    lineHeight: 1.4
rounded:
  square: "0px"
  control: "4px"
spacing:
  page-gutter: "clamp(30px, 4.6vw, 74px)"
  photo-gap: "clamp(12px, 1.4vw, 22px)"
  phone-gutter: "clamp(17px, 6.4vw, 34px)"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    height: "47px"
  button-line:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
  text-field:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.field}"
    rounded: "{rounded.control}"
    padding: "11px 12px"
  desktop-nav-link:
    textColor: "{colors.ink}"
  featured-package:
    backgroundColor: "{colors.wash}"
    padding: "0 0 18px"
---

# Design System: Shutterhaus Visuals

## Overview

**Creative North Star: "Photograph-led editorial"**

Each of the five main pages opens with a full-screen portrait by Alwin Newman. A two-line Instrument Serif title and one action sit at the lower left. Home leads to Work. On the other pages, a downward arrow points to the content below. Collection links and booking shortcuts go straight to the photographs or enquiry form.

- Alwin’s black-and-white photographs
- Instrument Serif headlines and Montserrat controls
- Off-white paper, charcoal panels and visible keyboard focus

## Colors

Off-white paper is the surface for Work, About, Sessions and Contact. Use charcoal for the Work booking panel and the contact details, and pale grey for the featured session and enquiry form. Choose charcoal or off-white type to suit the light in each photograph. Keep the faces and edges free of shading.

## Typography

Instrument Serif is the display face for page titles, package names, prices and section headings. Montserrat handles prose, navigation, controls and form labels. Use sentence case for action labels and page titles.

## Layout

Home fills the viewport with one static portrait, the navigation and the link to Work. Narrow layouts serve the windblown portrait at a size appropriate to the display, including Alwin’s full 3,456 × 5,184 source on high-density screens. On wide screens it aligns that portrait over the approved plaza composition, with its edges blended into the wider background.

Work opens with the backlit close-up from IMG_0308, then five collection covers with titles below the frames and a full-frame gallery. About opens with a street portrait and pairs the biography with Alwin’s beach photograph. Each cover fills the screen. Use the uncropped files from `public/heroes/` and adjust the focal point for each pose. Keep the gallery crops separate. On Work, About, Sessions and Contact, open on the chosen focal point and limit the pan to the useful part of the frame. Keep the eyes clear of the navigation and the sides of the screen. Hide the control when the photo already fits. Ease wheel steps and keyboard movement. Keep direct manipulation and reduced motion immediate. Keep the title and action stationary. The action opens the section at any point, and direct links still reach that content. On phones, Work places Landscapes and Families side by side at their natural ratios. Sessions puts prices, shoot specifications, photo counts and enquiry links above the package photographs. Its phone picker shows the price and duration of each choice. Contact places email and WhatsApp in the introduction, above the form on phones.

## Elevation & Depth

Use neutral surface fills and fine rules for structure. Keep the opening photograph visible from edge to edge, without a vignette or a separate title panel. The photo viewer frames the photograph with charcoal control bars. Zoom and Close sit above the photograph. The count sits alongside Zoom and Close. Nearby thumbnails, Previous and Next sit below, clear of device insets. Phone visitors see a screen-sized image on opening. Zoom requests the largest published image and supports dragging to inspect detail.

## Shapes

Photographs have square edges. Controls have a 4 px radius. Portrait and session thumbnails use 4:5 frames. The landscape and family collection covers show the complete photograph.

## Components

- **Navigation** places the wordmark and outlined booking action over each portrait. Use charcoal over the bright sky on Home and Work and off-white on the other pages. As visitors scroll, the header switches to charcoal on off-white paper. The compact header opens a keyboard-accessible drawer.
- **Buttons** use a compact silhouette with sentence-case Montserrat labels and a visible outline on keyboard focus.
- **Icons** use rounded, single-weight strokes alongside text labels. Button arrows and gallery chevrons respond to interaction, and new photographs settle in briefly inside the viewer. Reduced-motion preferences make these changes immediate.
- **Fields** have visible labels above the input, a thin grey border and a stronger ink border for invalid values.
- **Package cards** align their photographs, details and booking links. The featured package uses a pale grey fill and its existing recommendation label.

## Do's and Don'ts

- Do preserve the original pixels and keep the gallery and photo viewer monochrome.
- Do keep photo controls visible and respect reduced-motion preferences.
- Do keep session facts in the shared pricing data.
