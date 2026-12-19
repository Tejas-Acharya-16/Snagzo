package com.snagzo.ops.orders;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import org.hibernate.annotations.Immutable;

/**
 * An order as the storefront wrote it (table {@code orders}). Read-only here: the status only changes through
 * {@link FulfilmentService}'s compare-and-set, never by saving this entity. The jsonb columns are read as their
 * JSON text (Postgres returns jsonb as text), which is all the back office needs.
 */
@Entity
@Immutable
@Table(name = "orders")
public class ShopOrder {

  @Id
  private String id;

  @Column(name = "created_at")
  private OffsetDateTime createdAt;

  private OrderStatus status;

  private String payment;

  private String items;

  private String quote;

  /** Plain address, only on orders written before encryption was switched on. */
  private String address;

  private String phone;

  private Integer total;

  /** AES-256-GCM sealed address (see {@code com.snagzo.ops.crypto.PiiCipher}). */
  private String pii;

  @Column(name = "phone_hash")
  private String phoneHash;

  @Column(name = "referral_code")
  private String referralCode;

  protected ShopOrder() {}

  public String getId() { return id; }
  public OffsetDateTime getCreatedAt() { return createdAt; }
  public OrderStatus getStatus() { return status; }
  public String getPayment() { return payment; }
  public String getItems() { return items; }
  public String getQuote() { return quote; }
  public String getAddress() { return address; }
  public String getPhone() { return phone; }
  public int getTotal() { return total == null ? 0 : total; }
  public String getPii() { return pii; }
  public String getPhoneHash() { return phoneHash; }
  public String getReferralCode() { return referralCode; }
}
