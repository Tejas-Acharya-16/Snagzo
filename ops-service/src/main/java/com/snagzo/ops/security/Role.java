package com.snagzo.ops.security;

/**
 * OWNER sees everything: sales, refunds, reviews, referrals, users. PACKER is for whoever packs parcels: they see
 * the orders to pack and ship (with the address they need), and nothing about revenue.
 */
public enum Role {
  OWNER,
  PACKER;

  public String authority() {
    return "ROLE_" + name();
  }
}
