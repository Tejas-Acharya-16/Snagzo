package com.snagzo.core.pricing;

import java.util.List;

/** The price of a bag, field for field the same as CartQuote in src/lib/cart.ts. */
public record Quote(
    int count,
    int mrpTotal,
    int itemsTotal,
    int tagSaving,
    int multiBuy,
    String code,
    int codeDiscount,
    String codeLabel,
    String codeError,
    int shipping,
    int codFee,
    int fixTotal,
    int fixCount,
    int total,
    int totalSaving,
    List<String> nudges) {}
