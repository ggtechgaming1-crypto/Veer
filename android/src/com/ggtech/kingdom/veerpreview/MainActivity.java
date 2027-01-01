package com.ggtech.kingdom.veerpreview;
import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import android.net.Uri;
import java.io.InputStream;
import java.util.Locale;
public final class MainActivity extends Activity {
  private WebView web;
  @Override public void onCreate(Bundle state){
    super.onCreate(state);getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);immersive();
    web=new WebView(this);web.setBackgroundColor(0xff17130f);
    web.setLongClickable(false);web.setOnLongClickListener(new View.OnLongClickListener(){@Override public boolean onLongClick(View v){return true;}});
    setContentView(web);
    WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setSupportZoom(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    web.setWebViewClient(new WebViewClient(){
      @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
        Uri u=req.getUrl();if(!"https".equals(u.getScheme())||!"appassets.androidplatform.net".equals(u.getHost()))return blocked();
        String p=u.getPath();if(p==null||!p.startsWith("/game/")||p.contains("..")||p.contains("\\"))return blocked();
        try{String file=p.substring(6);InputStream in=getAssets().open("www/"+file);String low=file.toLowerCase(Locale.ROOT);
          String mime=low.endsWith(".html")?"text/html":low.endsWith(".js")?"application/javascript":low.endsWith(".png")?"image/png":low.endsWith(".webp")?"image/webp":low.endsWith(".glb")?"model/gltf-binary":low.endsWith(".b64")?"text/plain":low.endsWith(".json")?"application/json":"application/octet-stream";
          return new WebResourceResponse(mime,mime.startsWith("text/")||mime.equals("application/javascript")?"UTF-8":null,in);
        }catch(Exception ex){return blocked();}
      }
      @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){return !"appassets.androidplatform.net".equals(req.getUrl().getHost());}
    });
    web.loadUrl("https://appassets.androidplatform.net/game/index.html");
  }
  private WebResourceResponse blocked(){return new WebResourceResponse("text/plain","UTF-8",new java.io.ByteArrayInputStream(new byte[0]));}
  @Override public void onWindowFocusChanged(boolean focus){super.onWindowFocusChanged(focus);if(focus)immersive();}
  private void immersive(){getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY|View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN|View.SYSTEM_UI_FLAG_LAYOUT_STABLE);}
  @Override protected void onPause(){super.onPause();if(web!=null)web.onPause();}
  @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();immersive();}
  @Override protected void onDestroy(){if(web!=null){web.destroy();web=null;}super.onDestroy();}
}
