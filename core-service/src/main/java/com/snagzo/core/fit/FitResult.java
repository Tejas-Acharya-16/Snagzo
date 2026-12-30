package com.snagzo.core.fit;

import java.util.List;
import java.util.Map;

/**
 * The Fit Studio answer for one piece.
 *
 * @param recommended  id of the best available size for this body and preference, or null when none fits
 * @param thisPiece    how the size the buyer is looking at fits
 * @param garment      the measurements the 3D figure is drawn from (circumferences, not flat widths)
 * @param flaws        every flaw on the piece, placed on the body
 * @param allHidden    true when no flaw can be seen while it is worn
 */
public record FitResult(String pieceId, String category, Body body, String prefer, String recommended, SizeFit thisPiece,
                        List<SizeFit> sizes, Map<String, Double> garment, List<FlawOnYou> flaws, boolean allHidden,
                        String catalogVersion) {}
