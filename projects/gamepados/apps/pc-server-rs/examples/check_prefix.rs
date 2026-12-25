//! Prints every IPv4 adapter with the prefix length read out of
//! `IP_ADAPTER_UNICAST_ADDRESS.OnLinkPrefixLength`.
//!
//! Exists to VALIDATE THE FFI OFFSET. That field sits behind six declared-only
//! filler fields; if any offset is wrong the read silently returns a plausible
//! garbage number rather than failing, and a reply could then leave from the wrong
//! address (`reply_address`). Cross-check this output against
//! `Get-NetIPAddress -AddressFamily IPv4 | Select IPAddress, PrefixLength`.
//!
//! Adapters that are down are not listed (`oper_status`): compare with `Get-NetAdapter`.
//!
//! Run: cargo run --example check_prefix

fn main() {
    println!("{:<18} {:>6}  {}", "IPv4", "prefix", "adapter");
    println!("{}", "-".repeat(70));
    for (desc, ip, plen) in pc_server_rs::netdetect::adapters_with_prefix() {
        let shown = if plen == 0 { "?".to_string() } else { format!("/{plen}") };
        println!("{ip:<18} {shown:>6}  {desc}");
    }

    println!("\nchosen LAN ip : {}", pc_server_rs::netdetect::lan_ip());
    println!("phone cables  : {:?}", pc_server_rs::netdetect::tether_subnets());
}
