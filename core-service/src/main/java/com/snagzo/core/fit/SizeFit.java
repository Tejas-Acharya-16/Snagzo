package com.snagzo.core.fit;

import java.util.List;

/** How one size of the model fits. Lower score is better; any "bad" line rules the size out. */
public record SizeFit(String id, String size, boolean available, int score, boolean fits, String summary, List<FitLine> lines) {}
