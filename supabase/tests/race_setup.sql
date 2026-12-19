create table if not exists attempts (piece text not null, buyer text not null, won boolean not null);
truncate attempts, sold_pieces, piece_holds, orders cascade;
