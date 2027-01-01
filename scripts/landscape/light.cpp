// Offline sky visibility and soft sunlight bake for the village UV atlas.
// Read 3 vertices (world coordinates + UV in [0,1]) per triangle on stdin.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <vector>
using namespace std;
struct V {
    float x,y,z;
    V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
    V operator*(float s)const{return {x*s,y*s,z*s};}
    float dot(V b)const{return x*b.x+y*b.y+z*b.z;}
    V unit()const{return *this*(1/sqrtf(dot(*this)));}
};
struct Vertex {V p; float u,v;};
constexpr int N=1536;
constexpr int pixelCount=N*N;
vector<Vertex> verts;
vector<V> pos(pixelCount);
vector<float> depth(pixelCount),light(pixelCount);
vector<int> covered;
template<class F> void raster(V a,V b,V c,F draw){
    V ab=b+a*(-1),ac=c+a*(-1);
    float det=ab.x*ac.y-ac.x*ab.y;
    if(abs(det)<1e-5f)return;
    for(int y=max(0,int(min({a.y,b.y,c.y})));y<=min(N-1,int(max({a.y,b.y,c.y})));y++)
    for(int x=max(0,int(min({a.x,b.x,c.x})));x<=min(N-1,int(max({a.x,b.x,c.x})));x++){
        float u=((x+.5f-a.x)*ac.y-(y+.5f-a.y)*ac.x)/det;
        float v=(ab.x*(y+.5f-a.y)-ab.y*(x+.5f-a.x))/det;
        if(u>=0&&v>=0&&u+v<=1)draw(y*N+x,1-u-v,u,v);
    }
}
int main(){
    Vertex v;
    while(fread(&v,sizeof(v),1,stdin))verts.push_back(v);
    auto uv=[](Vertex a)->V{return {N*a.u,N*a.v,0};};
    for(size_t i=0;i<verts.size();i+=3){
        auto a=verts[i],b=verts[i+1],c=verts[i+2];
        raster(uv(a),uv(b),uv(c),[&](int j,float w,float u,float v){
            pos[j]=a.p*w+b.p*u+c.p*v; light[j]=.27f;
        });
    }
    for(int j=0;j<pixelCount;j++)if(light[j])covered.push_back(j);
    for(int k=0;k<48;k++){
        float t=k*2.399963f,h=(k+.5f)/36,r=sqrtf(max(0.f,1-h*h));
        V dir={r*cosf(t),h,r*sinf(t)};
        if(k>=36)dir=V{-.8f+.047f*cosf(t),1.1f,.45f+.047f*sinf(t)}.unit();
        V side=V{dir.z,0,-dir.x}.unit(),up={-side.z*dir.y,side.z*dir.x-side.x*dir.z,side.x*dir.y};
        auto project=[&](V p)->V{return {N*.5f+side.dot(p)*8,N*.5f+up.dot(p)*8,dir.dot(p)};};
        fill(depth.begin(),depth.end(),-200);
        for(size_t i=0;i<verts.size();i+=3){
            V a=project(verts[i].p),b=project(verts[i+1].p),c=project(verts[i+2].p);
            raster(a,b,c,[&](int j,float w,float u,float v){
                depth[j]=max(depth[j],a.z*w+b.z*u+c.z*v);
            });
        }
        for(int j:covered){
            V p=project(pos[j]);
            float delta=depth[int(p.y)*N+int(p.x)]-p.z;
            float visibility=clamp(1.5f-delta*3,0.f,1.f);
            light[j]+=k<36?.29f/36*visibility:.44f/12*visibility;
        }
    }
    fwrite(light.data(),sizeof(float),pixelCount,stdout);
}
