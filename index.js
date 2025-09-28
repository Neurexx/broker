import { KiteConnect } from "kiteconnect";

const kc = new KiteConnect({ api_key: "p5iptjycv3myix9y" });

async function main() {
    try {
        kc.setAccessToken("f2DzKI32CS18TnBF2czchn0EQiruv2NU")
    const trades= await kc.getProfile()
    console.log(trades)
    } catch (error) {
        console.log(error)
    }
    
}

      

main()