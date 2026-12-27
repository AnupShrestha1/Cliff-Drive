Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
public class Meter{
public static Bitmap Finish(Bitmap b,double[][] m,int w,int off){
int H=w/3;
Bitmap o=new Bitmap(w,H);
double scale=(m[0][3]+m[1][3])/(m[0][2]+m[1][2]);
double[][] profile=new double[4][];
for(int i=0;i<4;i++){
var q=m[i];var f=new double[720];
for(int j=0;j<720;j++){
double t=j*Math.PI/360;
for(double d=q[2]-12;d<q[2]+13;d+=.2){
Color p=b.GetPixel((int)Math.Round(q[0]+d*Math.Cos(t)),(int)Math.Round(q[1]+scale*d*Math.Sin(t)));
if(p.R+p.G+p.B>113){f[j]=d;break;}
}
}
profile[i]=f;
}
for(int x=0;x<w;x++){
int X=x+off,top=0;
while(top<180){
Color p=b.GetPixel(X,top);
if(p.G<=Math.Max(p.R,p.B)+5)break;
top++;
}
top+=2;
for(int y=(int)Math.Ceiling(top/scale);y<H;y++){
double u=X,v=y*scale;
for(int i=0;i<4;i++){
var q=m[i];double dx=X-q[0],dy=y-q[1]/scale,r=Math.Sqrt(dx*dx+dy*dy);
double R=Math.Round((m[i/2*2][2]+m[i/2*2+1][2])/2);
if(Math.Abs(r-R)>22)continue;
int j=(int)Math.Round(Math.Atan2(dy,dx)*360/Math.PI)+720;
double z=0;
for(int n=-3;n<=3;n++)z+=profile[i][(j+n)%720]/7;
double a=(z-R)*Math.Min(1,(22-Math.Abs(r-R))/16)/r;
u+=a*dx;v+=a*dy*scale;
}
int l=(int)u,h=(int)v;
Color A=b.GetPixel(l,h),B=b.GetPixel(Math.Min(l+1,b.Width-1),h),C=b.GetPixel(l,h+1),D=b.GetPixel(Math.Min(l+1,b.Width-1),h+1);
double a1=(1-u+l)*(1-v+h),a2=(u-l)*(1-v+h),a3=(1-u+l)*(v-h),a4=(u-l)*(v-h);
o.SetPixel(x,y,Color.FromArgb((int)(.5+A.R*a1+B.R*a2+C.R*a3+D.R*a4),(int)(.5+A.G*a1+B.G*a2+C.G*a3+D.G*a4),(int)(.5+A.B*a1+B.B*a2+C.B*a3+D.B*a4)));
}
}
return o;
}
public static double[] Measure(Bitmap b,double x,double y,double r){
double a=r,h=r;
for(int j=0;j<5;j++){
double dx=0,dy=0,da=0,dh=0,err=0;
for(int i=0;i<360;i++){
double t=i*Math.PI/180,c=Math.Cos(t),s=Math.Sin(t),d;
for(d=-20;d<20;d+=0.25){
Color p=b.GetPixel((int)Math.Round(x+(a+d)*c),(int)Math.Round(y+(h+d)*s));
if(p.R+p.G+p.B>113)break;
}
dx+=d*c;dy+=d*s;da+=d*(1+2*(c*c-s*s));dh+=d*(1-2*(c*c-s*s));err=Math.Max(err,Math.Abs(d));
}
x+=dx/180;y+=dy/180;a+=da/360;h+=dh/360;
if(j==4)Console.WriteLine("{0:F1} {1:F1} radii {2:F2} {3:F2} err {4:F2}",x,y,a,h,err);
}
return new double[]{x,y,a,h};
}
}
"@
$paths=ConvertFrom-Json '{"tipper":"C:\\Users\\USER\\.codex\\generated_images\\01a2b2a7-1260-73b1-b7b8-d5969b29baf1\\exec-bcbeee0a-2c67-44fa-839a-f3387dcece57.png","hauler":"C:\\Users\\USER\\.codex\\generated_images\\01a2b2a7-1260-73b1-b7b8-d5969b29baf1\\exec-b7b6bc86-2162-4e5f-8734-685956625a9d.png","euro":"C:\\Users\\USER\\.codex\\generated_images\\01a2b2a7-1260-73b1-b7b8-d5969b29baf1\\exec-6a210e85-e9b6-42b8-8877-f138738c08e4.png","longnose":"C:\\Users\\USER\\.codex\\generated_images\\01a2b2a7-1260-73b1-b7b8-d5969b29baf1\\exec-94df2462-dd45-4608-a7d8-6f90419edaf9.png"}'
$seeds=@{tipper=257,124,63,462,124,63,360,79,29,360,157,29;hauler=263,118,58,457,118,58,360,81,28,360,152,28;euro=230,116,60,419,116,60,325,75,29,325,147,29;longnose=252,126,66,467,126,66,360,81,32,360,162,32}
$layout=[ordered]@{}
$sheet=[Drawing.Bitmap]::new(1080,1440)
$g=[Drawing.Graphics]::FromImage($sheet)
$g.Clear([Drawing.Color]::FromArgb(46,111,178))
$g.InterpolationMode='HighQualityBicubic'
$row=0
foreach($k in $seeds.Keys){
$k
$b=[Drawing.Bitmap]::new($paths.$k)
$p=$seeds.$k
$m=for($i=0;$i -lt 12;$i+=3){,([Meter]::Measure($b,$p[$i]*3.0167,$p[$i+1]*3.0167,$p[$i+2]*3.0167))}
$w=2040
if($k -eq 'euro'){$w=1944}
$off=[int](($m[0][0]+$m[1][0]-$w)/2)
$scale=($m[0][3]+$m[1][3])/($m[0][2]+$m[1][2])
$o=[Meter]::Finish($b,$m,$w,$off)
$o.Save("$pwd\dash_$k.png")
$g.DrawImage($o,0,360*$row,1080,360)
$row++
$top=0
while(!$o.GetPixel($w/2,$top).A){$top++}
$entry=[ordered]@{width=$w;height=$o.Height;top=$top}
$circles=for($i=0;$i -lt 4;$i++){
$q=$m[$i]
$f=[Meter]::Measure($o,($q[0]-$off),($q[1]/$scale),$q[2])
$d=[ordered]@{x=[int]$f[0];y=[int]$f[1];r=[int](($f[2]+$f[3])/2)}
$entry[@('bigL','bigR','smallT','smallB')[$i]]=$d
$d
}
$layout[$k]=$entry
$c=[Drawing.Graphics]::FromImage($o)
$c.SmoothingMode='AntiAlias'
foreach($d in $circles){$c.DrawEllipse([Drawing.Pens]::Cyan,($d.x-$d.r),($d.y-$d.r),(2*$d.r),(2*$d.r))}
$c.Dispose()
$o.Save("$pwd\check_$k.png",[Drawing.Imaging.ImageFormat]::Png)
$o.Dispose()
$b.Dispose()
}

$g.Dispose()
$sheet.Save("$pwd\sheet_dash.png",[Drawing.Imaging.ImageFormat]::Png)
$layout | ConvertTo-Json -Depth 5 | Set-Content layout.json -Encoding ASCII
